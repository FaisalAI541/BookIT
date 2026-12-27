package com.bookit.backend.waitlist;

import com.bookit.backend.dto.*;
import com.bookit.backend.hold.InMemorySeatHoldStore;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.*;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:queue;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.waitlist.poll-ms=3600000", "app.mail.enabled=true", "app.mail.poll-ms=3600000"
})
@AutoConfigureMockMvc
class WaitlistIntegrationTest {
    @Autowired WaitlistService queue;
    @Autowired WaitlistEntries entries;
    @Autowired WaitlistWorker worker;
    @Autowired OfferMailer mail;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired BookingService bookings;
    @Autowired SeatHoldService holds;
    @Autowired InMemorySeatHoldStore store;
    @Autowired TransactionTemplate tx;
    @Autowired JwtService jwt;
    @Autowired MockMvc mvc;
    @MockitoBean JavaMailSender smtp;
    @MockitoSpyBean Clock clock;
    User buyer, first, second;
    Long id;
    Long booking;

    private User user() {
        return users.save(new User("Buyer", UUID.randomUUID() + "@example.org", "unused", Role.USER));
    }

    @BeforeEach
    void setup() {
        entries.deleteAll();
        store.clear();
        buyer = user();
        first = user();
        second = user();
        id = events.save(new Event("Live", "Music", "Hall", LocalDateTime.now().plusDays(2),
                1, new BigDecimal("200.00"))).getId();
        booking = bookings.createBooking(new CreateBookingRequest(id, 1), buyer).id();
    }

    @Test
    void demandIsAdminOnlyAndRanksOnlyUpcomingUnservedQueues() throws Exception {
        var admin = users.save(new User("Admin", "demand@example.org", "unused", Role.ADMIN));
        String token = "Bearer " + jwt.generateToken(admin);
        String path = "/api/admin/analytics/waitlist";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", "Bearer " + jwt.generateToken(first)))
                .andExpect(status().isForbidden());
        mvc.perform(get(path).header("Authorization", token)).andExpect(jsonPath("$").isEmpty());

        var earlier = events.save(new Event("Matinee", "", "Hall", LocalDateTime.now().plusDays(1),
                1, BigDecimal.TEN));
        var past = events.save(new Event("Yesterday", "", "Hall", LocalDateTime.now().minusDays(1),
                1, BigDecimal.TEN));
        entries.save(new WaitlistEntry(earlier.getId(), first.getId()));
        entries.save(new WaitlistEntry(past.getId(), first.getId()));
        release();
        mvc.perform(get(path).header("Authorization", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].eventId").value(id))
                .andExpect(jsonPath("$[0].waiting").value(2))
                .andExpect(jsonPath("$[0].userId").doesNotExist())
                .andExpect(jsonPath("$[0].holdId").doesNotExist());

        queue.promote(id);
        mvc.perform(get(path).header("Authorization", token))
                .andExpect(jsonPath("$[0].title").value("Matinee"))
                .andExpect(jsonPath("$[1].waiting").value(1));
        queue.leave(id, second.getId());
        mvc.perform(get(path).header("Authorization", token))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].eventId").value(earlier.getId()));
    }

    private void release() {
        assertThat(queue.join(id, first.getId()).position()).isOne();
        assertThat(queue.join(id, second.getId()).position()).isEqualTo(2);
        assertThat(queue.join(id, first.getId()).position()).isOne();
        bookings.cancelBooking(booking, buyer);
    }

    @Test
    void concurrentWorkersGiveOneSeatToFirstBuyerAndNotifyOnce() throws Exception {
        release();
        assertThatThrownBy(() -> holds.createHold(new CreateSeatHoldRequest(id, 1), buyer))
                .isInstanceOf(ResponseStatusException.class);
        var gate = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Void> action = () -> {
                gate.await(5, TimeUnit.SECONDS);
                queue.promote(id);
                return null;
            };
            var one = pool.submit(action);
            var two = pool.submit(action);
            one.get(10, TimeUnit.SECONDS);
            two.get(10, TimeUnit.SECONDS);
        }
        assertThat(store.activeHolds(id)).hasSize(1);
        var offer = queue.mine(first.getId()).getFirst();
        assertThat(offer.holdId()).isNotNull();
        assertThat(offer.expiresAt()).isBetween(Instant.now().plusSeconds(585), Instant.now().plusSeconds(600));
        assertThat(queue.mine(second.getId()).getFirst().position()).isOne();
        mail.sendDue();
        mail.sendDue();
        var sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(smtp).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly(first.getEmail());
        assertThat(sent.getValue().getText()).contains("/bookings").doesNotContain(offer.holdId());

        String path = "/api/payments/" + offer.holdId();
        mvc.perform(post(path + "/quote").header("Authorization", "Bearer " + jwt.generateToken(second)))
                .andExpect(status().isForbidden());
        String token = "Bearer " + jwt.generateToken(first);
        mvc.perform(post(path + "/quote").header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(post(path + "/order?total=22360").header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(post(path + "/simulate?success=true").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("CONFIRMED"));
        worker.sweep();
        assertThat(queue.mine(first.getId())).isEmpty();
        assertThat(queue.mine(second.getId()).getFirst().holdId()).isNull();
        assertThat(store.activeHolds(id)).isEmpty();
    }

    @Test
    void aReleasedOrdinaryHoldAlsoTriggersFifoAndStaleEmailsAreSkipped() {
        bookings.cancelBooking(booking, buyer);
        var temporary = holds.createHold(new CreateSeatHoldRequest(id, 1), buyer);
        assertThatThrownBy(() -> queue.join(id, buyer.getId())).isInstanceOf(ResponseStatusException.class);
        queue.join(id, first.getId());
        queue.join(id, second.getId());
        holds.releaseHold(temporary.holdId(), buyer);
        worker.sweep();
        assertThat(queue.mine(first.getId()).getFirst().holdId()).isNotNull();
        queue.leave(id, first.getId());
        mail.sendDue();
        verifyNoInteractions(smtp);
        worker.sweep();
        assertThat(queue.mine(second.getId()).getFirst().holdId()).isNotNull();
    }

    @Test
    void timeoutAdvancesQueueAndRejectsStaleCheckout() {
        release();
        worker.sweep();
        var old = queue.mine(first.getId()).getFirst();
        doReturn(old.expiresAt().plusSeconds(1)).when(clock).instant();
        worker.sweep();
        assertThat(queue.mine(first.getId())).isEmpty();
        assertThat(queue.mine(second.getId()).getFirst().holdId()).isNotNull();
        assertThatThrownBy(() -> bookings.createBooking(new CreateBookingRequest(id, 1, old.holdId()), first))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void rollbackReleasesRedisReservationAndLeavingPassesItOn() {
        release();
        tx.executeWithoutResult(status -> {
            queue.promote(id);
            assertThat(store.activeHolds(id)).hasSize(1);
            status.setRollbackOnly();
        });
        assertThat(store.activeHolds(id)).isEmpty();
        worker.sweep();
        queue.leave(id, first.getId());
        worker.sweep();
        assertThat(store.activeHolds(id)).singleElement().satisfies(h -> assertThat(h.userId()).isEqualTo(second.getId()));
    }

    @Test
    void apiIsPrivateAndAvailableShowsRejectJoins() throws Exception {
        String path = "/api/waitlist/" + id;
        mvc.perform(post(path)).andExpect(status().isUnauthorized());
        String token = "Bearer " + jwt.generateToken(first);
        mvc.perform(post(path).header("Authorization", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value(1));
        mvc.perform(get("/api/waitlist").header("Authorization", "Bearer " + jwt.generateToken(second)))
                .andExpect(jsonPath("$").isEmpty());
        mvc.perform(delete(path).header("Authorization", token)).andExpect(status().isNoContent());
        bookings.cancelBooking(booking, buyer);
        mvc.perform(post(path).header("Authorization", token)).andExpect(status().isConflict());
    }
}
