package com.bookit.backend.transfer;

import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.*;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import static com.bookit.backend.transfer.TransferService.Action.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:transfers;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.mail.enabled=true", "app.mail.poll-ms=3600000", "app.transfers.poll-ms=3600000"
})
@AutoConfigureMockMvc
class TransferIntegrationTest {
    @Autowired TransferService service;
    @Autowired Transfers transfers;
    @Autowired BookingService bookings;
    @Autowired EntryService entry;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired TransferMailer mailer;
    @Autowired com.bookit.backend.messaging.BookingNotificationService bookingMail;
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @MockitoBean JavaMailSender smtp;
    User buyer, friend, other;
    Long booking, event;

    private User account() {
        return users.save(new User("Guest", UUID.randomUUID() + "@example.org", "unused", Role.USER));
    }

    @BeforeEach
    void setup() {
        buyer = account();
        friend = account();
        other = account();
        event = events.save(new Event("Concert", "", "Hall", LocalDateTime.now().plusHours(5),
                10, new BigDecimal("500.00"))).getId();
        booking = bookings.createBooking(new CreateBookingRequest(event, 2), buyer).id();
    }

    private Long invite() {
        return service.invite(booking, buyer.getId(), friend.getEmail());
    }

    @Test
    void transferMovesAllSeatsRotatesCodeAndPreservesOriginalRefund() {
        var original = entry.issue(booking, buyer).code();
        var seats = bookings.getBookingById(booking, buyer).seatNumbers();
        var id = invite();
        assertThat(entry.issue(booking, buyer).code()).isEqualTo(original);
        assertThat(service.history(friend.getId()).getFirst().expiresAt()).isBefore(Instant.now().plusSeconds(18001));
        service.decide(id, friend.getId(), ACCEPT);
        assertThat(bookings.getMyBookings(buyer)).isEmpty();
        assertThat(bookings.getBookingById(booking, friend).seatNumbers()).isEqualTo(seats);
        assertThat(events.findById(event).orElseThrow().getAvailableSeats()).isEqualTo(8);
        assertThatThrownBy(() -> entry.issue(booking, buyer)).isInstanceOf(ResponseStatusException.class);
        assertThat(entry.scan(event, original, other).state()).isEqualTo(EntryService.State.INVALID);
        assertThat(entry.issue(booking, friend).code()).isNotNull().isNotEqualTo(original);
        assertThatThrownBy(() -> bookings.cancelBooking(booking, buyer)).isInstanceOf(ResponseStatusException.class);
        var next = service.invite(booking, friend.getId(), other.getEmail());
        service.decide(next, other.getId(), ACCEPT);
        bookings.recordRefund(booking, buyer);
        assertThat(events.findById(event).orElseThrow().getAvailableSeats()).isEqualTo(10);
    }

    @Test
    void authenticatedEndpointsScopeHistoryAndActions() throws Exception {
        String token = "Bearer " + jwt.generateToken(buyer);
        String recipient = "Bearer " + jwt.generateToken(friend);
        mvc.perform(get("/api/transfers")).andExpect(status().isUnauthorized());
        String id = mvc.perform(post("/api/transfers").header("Authorization", token)
                .contentType("application/json").content("{\"bookingId\":" + booking + ",\"email\":\"" +
                        friend.getEmail().toUpperCase(Locale.ROOT) + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        mvc.perform(get("/api/transfers").header("Authorization", recipient))
                .andExpect(jsonPath("$[0].incoming").value(true)).andExpect(jsonPath("$[0].title").value("Concert"));
        mvc.perform(get("/api/transfers").header("Authorization", "Bearer " + jwt.generateToken(other)))
                .andExpect(jsonPath("$.length()").value(0));
        String path = "/api/transfers/" + id + "/";
        mvc.perform(post(path + "ACCEPT").header("Authorization", token)).andExpect(status().isNotFound());
        mvc.perform(post(path + "WITHDRAW").header("Authorization", recipient)).andExpect(status().isNotFound());
        mvc.perform(post(path + "DECLINE").header("Authorization", recipient)).andExpect(status().isNoContent());
        mvc.perform(post(path + "ACCEPT").header("Authorization", recipient)).andExpect(status().isConflict());
        assertThatThrownBy(() -> service.invite(booking, other.getId(), friend.getEmail())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.invite(booking, buyer.getId(), buyer.getEmail())).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void withdrawalAndExpiryLeaveOwnerInControl() {
        var id = invite();
        service.decide(id, buyer.getId(), WITHDRAW);
        var expired = transfers.findById(invite()).orElseThrow();
        expired.expiresAt = Instant.now().minusSeconds(1);
        transfers.save(expired);
        assertThatThrownBy(() -> service.decide(expired.id, friend.getId(), ACCEPT)).isInstanceOf(ResponseStatusException.class);
        service.expire();
        assertThat(transfers.findById(expired.id).orElseThrow().state).isEqualTo(TicketTransfer.State.EXPIRED);
        assertThat(invite()).isNotNull();
    }

    @Test
    void delayedReceiptCannotReachTheNewOwner() {
        service.decide(invite(), friend.getId(), ACCEPT);
        var job = jdbc.queryForObject("select message_id from booking_emails where booking_id = ?", String.class, booking);
        bookingMail.deliver(job);
        verifyNoInteractions(smtp);
        assertThat(jdbc.queryForObject("select state from booking_emails where message_id = ?", String.class, job))
                .isEqualTo("SKIPPED");
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void mailReplaysAndResponsesUseCommittedState() {
        var id = invite();
        mailer.deliver(id);
        mailer.deliver(id);
        verify(smtp).send(argThat((SimpleMailMessage m) -> friend.getEmail().equals(m.getTo()[0])));
        service.decide(id, friend.getId(), ACCEPT);
        mailer.deliver(id);
        verify(smtp).send(argThat((SimpleMailMessage m) -> buyer.getEmail().equals(m.getTo()[0])));
    }

    private boolean success(Runnable action) {
        try {
            action.run();
            return true;
        } catch (ResponseStatusException expected) {
            assertThat(expected.getStatusCode().value()).isIn(403, 409);
            return false;
        }
    }

    private void race(Callable<Boolean> first, Callable<Boolean> second) throws Exception {
        try (var pool = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            var a = pool.submit(() -> { barrier.await(); return first.call(); });
            var b = pool.submit(() -> { barrier.await(); return second.call(); });
            assertThat(List.of(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
        }
    }

    @Test
    void onlyOneInviteAndOneAcceptanceWin() throws Exception {
        race(() -> success(this::invite), () -> success(this::invite));
        var id = service.history(friend.getId()).getFirst().id();
        Runnable accept = () -> service.decide(id, friend.getId(), ACCEPT);
        race(() -> success(accept), () -> success(accept));
    }

    @Test
    void checkInAndAcceptanceCannotBothWin() throws Exception {
        var code = entry.issue(booking, buyer).code();
        var id = invite();
        race(() -> success(() -> service.decide(id, friend.getId(), ACCEPT)),
                () -> entry.scan(event, code, other).state() == EntryService.State.ADMITTED);
        assertThat(service.history(buyer.getId()).getFirst().state())
                .isIn(TicketTransfer.State.INVALIDATED, TicketTransfer.State.ACCEPTED);
    }

    @Test
    void senderCancellationAndAcceptanceCannotBothWin() throws Exception {
        var id = invite();
        race(() -> success(() -> service.decide(id, friend.getId(), ACCEPT)),
                () -> success(() -> bookings.cancelBooking(booking, buyer)));
        assertThat(service.history(buyer.getId()).getFirst().state())
                .isIn(TicketTransfer.State.INVALIDATED, TicketTransfer.State.ACCEPTED);
    }
}
