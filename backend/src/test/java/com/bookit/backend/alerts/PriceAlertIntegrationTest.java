package com.bookit.backend.alerts;

import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.*;
import com.bookit.backend.pricing.PriceChange;
import com.bookit.backend.repository.*;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.BookingService;
import java.math.BigDecimal;
import java.time.*;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:pricealerts;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.mail.enabled=true", "app.mail.poll-ms=3600000"
})
@AutoConfigureMockMvc
class PriceAlertIntegrationTest {
    @Autowired PriceAlertService service;
    @Autowired PriceAlerts alerts;
    @Autowired BookingService bookings;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired TransactionTemplate tx;
    @Autowired JwtService jwt;
    @Autowired MockMvc mvc;
    @Autowired AlertMailer mailer;
    @Autowired ObjectMapper mapper;
    @MockitoBean JavaMailSender smtp;
    User buyer, other;
    Long id, booking;
    String path, token;

    private User user() {
        return users.save(new User("Buyer", UUID.randomUUID() + "@example.org", "unused", Role.USER));
    }

    @BeforeEach
    void setup() {
        alerts.deleteAll();
        buyer = user();
        other = user();
        var event = new Event("Orbit", "", "Hall", LocalDateTime.now().plusDays(2), 10, BigDecimal.valueOf(500));
        event.setDemandRule(new DemandRule(true, 110, 125, 140, 150));
        event.setAvailableSeats(7);
        id = events.save(event).getId();
        booking = bookings.createBooking(new CreateBookingRequest(id, 1), other).id();
        path = "/api/price-alerts/events/" + id;
        token = "Bearer " + jwt.generateToken(buyer);
    }

    @Test
    void apiRequiresOwnerAndUpdatesRatherThanDuplicating() throws Exception {
        mvc.perform(get("/api/price-alerts")).andExpect(status().isUnauthorized());
        mvc.perform(put(path).header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"targetPaise\":0}")).andExpect(status().isBadRequest());
        mvc.perform(put(path).header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"targetPaise\":55000}")).andExpect(status().isConflict());
        for (long target : new long[]{54000,51000}) {
            mvc.perform(put(path).header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"targetPaise\":" + target + "}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.targetPaise").value((int) target));
        }
        assertThat(alerts.count()).isOne();
        String item = "/api/price-alerts/" + alerts.findAll().getFirst().id;
        String stranger = "Bearer " + jwt.generateToken(other);
        mvc.perform(get("/api/price-alerts").header("Authorization", stranger))
                .andExpect(jsonPath("$.items").isEmpty());
        bookings.cancelBooking(booking, other);
        mvc.perform(post(item + "/read").header("Authorization", stranger)).andExpect(status().isNotFound());
        mvc.perform(delete(item).header("Authorization", stranger)).andExpect(status().isNotFound());
        mvc.perform(get("/api/price-alerts").header("Authorization", token))
                .andExpect(jsonPath("$.items[0].seen").value(false))
                .andExpect(jsonPath("$.items[0].matchedPaise").value(50000));
        mvc.perform(post(item + "/read").header("Authorization", token)).andExpect(status().isNoContent());
        assertThat(service.mine(buyer.getId()).items().getFirst().seen()).isTrue();
        mvc.perform(delete(item).header("Authorization", token)).andExpect(status().isNoContent());
        assertThat(alerts.count()).isZero();
    }

    @Test
    void exactMatchIsDurableAndReplaySafe() {
        service.watch(buyer.getId(), id, 50000);
        service.watch(other.getId(), id, 49000);
        bookings.cancelBooking(booking, other);
        bookings.createBooking(new CreateBookingRequest(id, 1), other);
        assertThat(service.mine(other.getId()).items().getFirst().matchedAt()).isNull();
        assertThat(service.mine(buyer.getId()).items().getFirst().matchedPaise()).isEqualTo(50000);
        service.watch(buyer.getId(), id, 50500);
        var consumer = new AlertConsumer(mailer, mapper);
        String payload = mapper.writeValueAsString(new PriceChange(id, 55000, 50000, 3, 100, "CANCELLATION", Instant.now()));
        consumer.receive("bad payload");
        consumer.receive(payload);
        consumer.receive(payload);
        mailer.drain();
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(smtp).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly(buyer.getEmail());
        assertThat(sent.getValue().getText()).contains("₹500.00", "/events/" + id);
        assertThat(service.mine(buyer.getId()).items()).hasSize(2);
    }

    @Test
    void rollbackAndRemovalPreventDelivery() {
        var item = service.watch(buyer.getId(), id, 50000);
        tx.executeWithoutResult(status -> {
            bookings.cancelBooking(booking, other);
            status.setRollbackOnly();
        });
        assertThat(service.mine(buyer.getId()).items().getFirst().matchedAt()).isNull();
        service.remove(buyer.getId(), item.id());
        bookings.cancelBooking(booking, other);
        mailer.drain();
        verifyNoInteractions(smtp);
        assertThatThrownBy(() -> service.watch(buyer.getId(), id, 50000))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void retriesAfterSmtpFailureWithoutDuplicatingTheNotification() {
        var item = service.watch(buyer.getId(), id, 50000);
        bookings.cancelBooking(booking, other);
        doThrow(new MailSendException("offline")).doNothing().when(smtp).send(any(SimpleMailMessage.class));
        mailer.drain();
        mailer.drain();
        verify(smtp).send(any(SimpleMailMessage.class));
        var row = alerts.findById(item.id()).orElseThrow();
        assertThat(row.mailDue).isAfter(Instant.now());
        row.mailDue = Instant.now().minusSeconds(1);
        alerts.save(row);
        mailer.drain();
        verify(smtp,times(2)).send(any(SimpleMailMessage.class));
        assertThat(alerts.findById(item.id()).orElseThrow().mailDue).isNull();
        assertThat(service.mine(buyer.getId()).items()).hasSize(1);
    }
}
