package com.bookit.backend.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.hold.InMemorySeatHoldStore;
import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.model.Event;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.BookingService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class BookingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BookingService bookingService;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EventCache eventCache;

    @Autowired
    private InMemorySeatHoldStore seatHoldStore;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    private User alice;
    private User bob;
    private User admin;
    private String aliceToken;
    private String bobToken;
    private String adminToken;
    private Event futureEvent;

    @BeforeEach
    void setUp() {
        cleanDatabase();

        alice = userRepository.save(new User(
                "Alice", "alice@example.com", passwordEncoder.encode("Password123!"), Role.USER));
        bob = userRepository.save(new User(
                "Bob", "bob@example.com", passwordEncoder.encode("Password123!"), Role.USER));
        admin = userRepository.save(new User(
                "Admin", "admin@example.com", passwordEncoder.encode("Password123!"), Role.ADMIN));

        aliceToken = jwtService.generateToken(alice);
        bobToken = jwtService.generateToken(bob);
        adminToken = jwtService.generateToken(admin);

        futureEvent = eventRepository.save(new Event(
                "Spring Boot Live",
                "Backend workshop",
                "Bengaluru Tech Hub",
                LocalDateTime.now().plusDays(14),
                10,
                new BigDecimal("499.00")
        ));
    }

    @AfterEach
    void tearDown() {
        cleanDatabase();
    }

    private void cleanDatabase() {
        bookingRepository.deleteAll();
        eventRepository.deleteAll();
        userRepository.deleteAll();
        eventCache.evictAll();
        seatHoldStore.clear();
    }

    @Test
    void bookingEndpointsRequireAuthentication() throws Exception {
        CreateBookingRequest request = new CreateBookingRequest(futureEvent.getId(), 2);

        mockMvc.perform(post("/api/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/bookings/me"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/bookings/1"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/bookings/1/cancel"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createListGetAndCancelBookingFlow() throws Exception {
        CreateBookingRequest request = new CreateBookingRequest(futureEvent.getId(), 3);

        MvcResult createResult = mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.userId", is(alice.getId().intValue())))
                .andExpect(jsonPath("$.eventId", is(futureEvent.getId().intValue())))
                .andExpect(jsonPath("$.eventTitle", is("Spring Boot Live")))
                .andExpect(jsonPath("$.seats", is(3)))
                .andExpect(jsonPath("$.totalPrice", is(1497.0)))
                .andExpect(jsonPath("$.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.cancelledAt").doesNotExist())
                .andReturn();

        Long bookingId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id")
                .asLong();

        Event updatedEvent = eventRepository.findById(futureEvent.getId()).orElseThrow();
        assertThat(updatedEvent.getAvailableSeats()).isEqualTo(7);

        mockMvc.perform(get("/api/bookings/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is(bookingId.intValue())));

        mockMvc.perform(get("/api/bookings/" + bookingId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/bookings/" + bookingId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(bookingId.intValue())));

        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("CANCELLED")))
                .andExpect(jsonPath("$.cancelledAt", notNullValue()));

        Event restoredEvent = eventRepository.findById(futureEvent.getId()).orElseThrow();
        assertThat(restoredEvent.getAvailableSeats()).isEqualTo(10);

        // Idempotent second cancel must not restore seats more than once.
        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("CANCELLED")));

        Event stillRestored = eventRepository.findById(futureEvent.getId()).orElseThrow();
        assertThat(stillRestored.getAvailableSeats()).isEqualTo(10);
    }

    @Test
    void rejectsInvalidBookingRequests() throws Exception {
        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateBookingRequest(futureEvent.getId(), 0))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateBookingRequest(9999L, 2))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateBookingRequest(futureEvent.getId(), 11))))
                .andExpect(status().isConflict());

        Event pastEvent = eventRepository.save(new Event(
                "Past Event",
                "Already happened",
                "Old Venue",
                LocalDateTime.now().minusDays(1),
                20,
                new BigDecimal("100.00")
        ));

        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateBookingRequest(pastEvent.getId(), 1))))
                .andExpect(status().isConflict());
    }

    @Test
    void concurrentBookingsDoNotOversellAvailableSeats() throws Exception {
        Event limitedEvent = eventRepository.save(new Event(
                "Limited Concert",
                "Only 5 seats",
                "Arena",
                LocalDateTime.now().plusDays(7),
                5,
                new BigDecimal("250.00")
        ));

        int totalRequests = 10;
        ExecutorService executor = Executors.newFixedThreadPool(totalRequests);
        CountDownLatch ready = new CountDownLatch(totalRequests);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger(0);
        AtomicInteger conflicts = new AtomicInteger(0);
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < totalRequests; i++) {
            User buyer = (i % 2 == 0) ? alice : bob;
            futures.add(executor.submit(() -> {
                ready.countDown();
                start.await();
                try {
                    bookingService.createBooking(new CreateBookingRequest(limitedEvent.getId(), 1), buyer);
                    succeeded.incrementAndGet();
                } catch (ResponseStatusException ex) {
                    if (ex.getStatusCode() == HttpStatus.CONFLICT) {
                        conflicts.incrementAndGet();
                    } else {
                        throw ex;
                    }
                }
                return null;
            }));
        }

        ready.await();
        start.countDown();
        for (Future<?> future : futures) {
            future.get();
        }
        executor.shutdown();

        assertThat(succeeded.get()).isEqualTo(5);
        assertThat(conflicts.get()).isEqualTo(5);

        Event finalEvent = eventRepository.findById(limitedEvent.getId()).orElseThrow();
        assertThat(finalEvent.getAvailableSeats()).isZero();
        assertThat(bookingRepository.findAll())
                .filteredOn(b -> b.getEvent().getId().equals(limitedEvent.getId())
                        && b.getStatus() == BookingStatus.CONFIRMED)
                .hasSize(5);
    }

    @Autowired
    private com.bookit.backend.service.EntryService entry;

    private String pass(long id) throws Exception {
        var response = mockMvc.perform(post("/api/bookings/{id}/pass", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state", is("VALID")))
                .andReturn().getResponse();
        return objectMapper.readTree(response.getContentAsString()).path("code").asString();
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder scan(
            long event, String code, String token) throws Exception {
        return post("/api/entry/scan").contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .content(objectMapper.writeValueAsString(java.util.Map.of("eventId", event, "code", code)));
    }

    @Test
    void onlyOwnerGetsPassAndOnlyStaffCanAdmitOnceForTheRightEvent() throws Exception {
        long event = futureEvent.getId();
        long id = bookingService.createBooking(new CreateBookingRequest(event, 3), alice).id();
        String code = pass(id);
        assertThat(pass(id)).isEqualTo(code);
        var staff = userRepository.save(new User("Gate", "gate@example.org", "unused", Role.STAFF));
        String staffToken = jwtService.generateToken(staff);
        for (String token : List.of(bobToken, adminToken, staffToken)) {
            mockMvc.perform(post("/api/bookings/{id}/pass", id).header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                    .andExpect(status().isNotFound());
        }
        mockMvc.perform(post("/api/entry/scan")).andExpect(status().isUnauthorized());
        mockMvc.perform(scan(event, code, aliceToken)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/entry/attendance").header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(scan(event, "bad", staffToken)).andExpect(status().isBadRequest());
        mockMvc.perform(scan(event, java.util.UUID.randomUUID().toString(), staffToken))
                .andExpect(jsonPath("$.state", is("INVALID")));
        mockMvc.perform(scan(event + 1, code, staffToken)).andExpect(jsonPath("$.state", is("WRONG_EVENT")));
        mockMvc.perform(scan(event, code, staffToken)).andExpect(jsonPath("$.state", is("ADMITTED")))
                .andExpect(jsonPath("$.seats", is(3))).andExpect(jsonPath("$.checkedInAt", notNullValue()));
        mockMvc.perform(scan(event, code, adminToken)).andExpect(jsonPath("$.state", is("ALREADY_USED")))
                .andExpect(jsonPath("$.seats", is(0)));
        mockMvc.perform(post("/api/bookings/{id}/cancel", id).header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/api/entry/attendance").header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(jsonPath("$[0].admitted", is(3))).andExpect(jsonPath("$[0].confirmed", is(3)));
    }

    @Test
    void printedPassStopsWorkingAfterCancellationOrExpiry() throws Exception {
        long event = futureEvent.getId();
        long id = bookingService.createBooking(new CreateBookingRequest(event, 2), alice).id();
        String code = pass(id);
        bookingService.cancelBooking(id, alice);
        mockMvc.perform(scan(event, code, adminToken)).andExpect(jsonPath("$.state", is("CANCELLED")));
        String next = pass(bookingService.createBooking(new CreateBookingRequest(event, 2), alice).id());
        assertThat(next).isNotEqualTo(code);
        futureEvent.setEventDate(LocalDateTime.now().minusHours(7));
        eventRepository.save(futureEvent);
        mockMvc.perform(scan(event, next, adminToken)).andExpect(jsonPath("$.state", is("EXPIRED")));
    }

    @Test
    void concurrentGatesAndCancellationHaveExactlyOneWinner() throws Exception {
        long event = futureEvent.getId();
        long id = bookingService.createBooking(new CreateBookingRequest(event, 2), alice).id();
        var code = java.util.UUID.fromString(pass(id));
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(3)) {
            var scans = new ArrayList<Future<Boolean>>();
            for (int i = 0; i < 2; i++) {
                scans.add(pool.submit(() -> {
                    start.await();
                    return entry.scan(event, code, admin).seats() == 2;
                }));
            }
            var cancelled = pool.submit(() -> {
                start.await();
                try {
                    bookingService.cancelBooking(id, alice);
                    return true;
                } catch (ResponseStatusException ex) {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    return false;
                }
            });
            start.countDown();
            int winners = cancelled.get() ? 1 : 0;
            for (var scan : scans) if (scan.get()) winners++;
            assertThat(winners).isOne();
            assertThat(eventRepository.findById(event).orElseThrow().getAvailableSeats())
                    .isEqualTo(cancelled.get() ? 10 : 8);
        }
    }
}
