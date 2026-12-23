package com.bookit.backend.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.dto.CreateSeatHoldRequest;
import com.bookit.backend.dto.SeatHoldResponse;
import com.bookit.backend.hold.InMemorySeatHoldStore;
import com.bookit.backend.messaging.BookingEventMessage;
import com.bookit.backend.messaging.BookingEventType;
import com.bookit.backend.messaging.InMemoryBookingEventPublisher;
import com.bookit.backend.model.Event;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.SeatHoldService;
import com.bookit.backend.service.BookingService;
import com.bookit.backend.service.SeatMapService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.SubscribableChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionTemplate;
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
class SeatHoldAndCacheIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SeatHoldService seatHoldService;

    @Autowired
    private EventCache eventCache;

    @Autowired
    private InMemorySeatHoldStore seatHoldStore;

    @Autowired
    private InMemoryBookingEventPublisher bookingEventPublisher;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private UserRepository userRepository;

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
    private Event event;

    @BeforeEach
    void setUp() {
        cleanState();

        alice = userRepository.save(new User(
                "Alice", "alice@example.com", passwordEncoder.encode("Password123!"), Role.USER));
        bob = userRepository.save(new User(
                "Bob", "bob@example.com", passwordEncoder.encode("Password123!"), Role.USER));
        admin = userRepository.save(new User(
                "Admin", "admin@example.com", passwordEncoder.encode("Password123!"), Role.ADMIN));

        aliceToken = jwtService.generateToken(alice);
        bobToken = jwtService.generateToken(bob);
        adminToken = jwtService.generateToken(admin);

        event = eventRepository.save(new Event(
                "Kafka Summit",
                "Distributed systems track",
                "Bengaluru Arena",
                LocalDateTime.now().plusDays(14),
                10,
                new BigDecimal("999.00")
        ));
    }

    @AfterEach
    void tearDown() {
        cleanState();
    }

    private void cleanState() {
        bookingRepository.deleteAll();
        eventRepository.deleteAll();
        userRepository.deleteAll();
        eventCache.evictAll();
        seatHoldStore.clear();
        bookingEventPublisher.clear();
    }

    @Test
    void arenaCheckoutCanRetryAndCancelWithoutLosingSeats() throws Exception {
        String token = "Bearer " + aliceToken;
        String seats = "/api/events/" + event.getId() + "/seats";
        mockMvc.perform(get(seats)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pricing.layout", is("concert")))
                .andExpect(jsonPath("$.pricing.bands[0].paise", is(149850)));
        var request = new CreateSeatHoldRequest(event.getId(), 3, List.of(1, 3, 4));
        var response = mockMvc.perform(post("/api/holds").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String path = "/api/payments/" + objectMapper.readValue(response.getContentAsString(), SeatHoldResponse.class).holdId();
        mockMvc.perform(post(path + "/quote").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.subtotal", is(374625))).andExpect(jsonPath("$.total", is(381705)));
        mockMvc.perform(post(path + "/order?total=381705").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.state", is("PENDING")));
        mockMvc.perform(post(path + "/simulate?success=false").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.state", is("FAILED")));
        mockMvc.perform(post(path + "/simulate?success=true").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.state", is("CONFIRMED")));
        mockMvc.perform(get(seats)).andExpect(jsonPath("$.booked.length()", is(3)));
        var booking = bookingRepository.findAll().getFirst();
        assertThat(booking.getTotalPrice()).isEqualByComparingTo("3817.05");
        mockMvc.perform(post("/api/bookings/" + booking.getId() + "/cancel").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk());
        mockMvc.perform(get(seats)).andExpect(jsonPath("$.booked.length()", is(0)))
                .andExpect(jsonPath("$.held.length()", is(0)));
        mockMvc.perform(get("/api/payments").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$[0].state", is("REFUND_REQUIRED")));
    }

    @Test
    void screeningHoldsAreIndependentAndKeepMovieDetails() throws Exception {
        var screening = new com.bookit.backend.model.Screening("orbit", "Hindi", "2D", "Screen 1", null, null);
        List<Long> ids = new ArrayList<>();
        for (int hour : List.of(12, 16)) {
            Event show = new Event("Orbit", "", "Cinema, Mumbai", LocalDateTime.now().plusDays(2).withHour(hour),
                    12, BigDecimal.TEN, "MOVIE");
            show.setScreening(screening);
            ids.add(eventRepository.save(show).getId());
        }
        createHold(aliceToken, ids.get(0), 2);
        for (Long id : ids) {
            mockMvc.perform(get("/api/events/" + id))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.screening.releaseKey", is("orbit")))
                    .andExpect(jsonPath("$.screening.auditorium", is("Screen 1")))
                    .andExpect(jsonPath("$.availableSeats", is(id.equals(ids.get(0)) ? 10 : 12)));
        }
    }

    @Test
    void holdEndpointsRequireAuthentication() throws Exception {
        CreateSeatHoldRequest request = new CreateSeatHoldRequest(event.getId(), 2);

        mockMvc.perform(post("/api/holds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/holds/missing-id"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(delete("/api/holds/missing-id"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void holdReservesSeatsFromOtherUsersAndUpdatesCachedAvailability() throws Exception {
        // Warm cache first
        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(10)));
        assertThat(eventCache.getEvent(event.getId())).isPresent();

        // Alice holds 6 seats
        SeatHoldResponse hold = createHold(aliceToken, event.getId(), 6);
        assertThat(hold.holdId()).isNotBlank();
        assertThat(hold.eventId()).isEqualTo(event.getId());
        assertThat(hold.userId()).isEqualTo(alice.getId());

        // Event read reflects 10 - 6 = 4 effective available seats even while cached
        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(4)));

        mockMvc.perform(get("/api/events"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].availableSeats", is(4)));

        // Bob cannot hold 5 seats
        mockMvc.perform(post("/api/holds")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateSeatHoldRequest(event.getId(), 5))))
                .andExpect(status().isConflict());

        // Bob cannot bypass hold via direct booking for 5 seats
        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateBookingRequest(event.getId(), 5))))
                .andExpect(status().isConflict());

        // Bob cannot read or release Alice's hold
        mockMvc.perform(get("/api/holds/" + hold.holdId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/holds/" + hold.holdId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        // Admin can inspect Alice's hold
        mockMvc.perform(get("/api/holds/" + hold.holdId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.holdId", is(hold.holdId())));

        // Alice releases hold -> all 10 seats are available again
        mockMvc.perform(delete("/api/holds/" + hold.holdId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(10)));

        mockMvc.perform(get("/api/holds/" + hold.holdId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void bookingWithHoldConsumesHoldEnforcesRulesAndEvictsCache() throws Exception {
        // Warm cache
        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(10)));
        assertThat(eventCache.getEvent(event.getId())).isPresent();

        SeatHoldResponse hold = createHold(aliceToken, event.getId(), 4);

        // Bob cannot use Alice's hold
        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateBookingRequest(event.getId(), 4, hold.holdId()))))
                .andExpect(status().isForbidden());

        // Alice cannot mismatch seat count
        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateBookingRequest(event.getId(), 3, hold.holdId()))))
                .andExpect(status().isBadRequest());

        // Alice converts hold into confirmed booking
        MvcResult bookingResult = mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateBookingRequest(event.getId(), 4, hold.holdId()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id", notNullValue()))
                .andExpect(jsonPath("$.seats", is(4)))
                .andReturn();

        Long bookingId = objectMapper.readTree(bookingResult.getResponse().getContentAsString())
                .get("id").asLong();

        // Hold is consumed and cannot be reused
        assertThat(seatHoldStore.getHold(hold.holdId())).isEmpty();
        mockMvc.perform(post("/api/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateBookingRequest(event.getId(), 4, hold.holdId()))))
                .andExpect(status().isConflict());

        // Cache was evicted after commit and now reflects 6 DB seats
        assertThat(eventCache.getEvent(event.getId())).isEmpty();
        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(6)));
        assertThat(eventCache.getEvent(event.getId())).isPresent();

        // Cancel booking -> cache is evicted, returns 10 seats, and publishes BOOKING_CANCELLED once
        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk());

        assertThat(eventCache.getEvent(event.getId())).isEmpty();
        mockMvc.perform(get("/api/events/" + event.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableSeats", is(10)));

        // Repeated idempotent cancel does not emit a duplicate cancellation event
        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk());

        List<BookingEventMessage> events = bookingEventPublisher.getPublishedEvents();
        assertThat(events).hasSize(2);
        assertThat(events.get(0).eventType()).isEqualTo(BookingEventType.BOOKING_CREATED);
        assertThat(events.get(0).bookingId()).isEqualTo(bookingId);
        assertThat(events.get(0).userEmail()).isEqualTo("alice@example.com");
        assertThat(events.get(1).eventType()).isEqualTo(BookingEventType.BOOKING_CANCELLED);
        assertThat(events.get(1).bookingId()).isEqualTo(bookingId);
    }

    @Test
    void selectedSeatsStayReservedAcrossLegacyBookingAndReopenOnCancellation() throws Exception {
        var id = event.getId();
        var numbers = List.of(9, 10);
        var hold = seatHoldService.createHold(new CreateSeatHoldRequest(id, 2, numbers), alice);
        mockMvc.perform(get("/api/events/" + id + "/seats")).andExpect(status().isOk())
                .andExpect(jsonPath("$.held.length()", is(2)));

        mockMvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(
                        new CreateBookingRequest(id, 2, null, numbers)))).andExpect(status().isConflict());
        mockMvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(
                        new CreateBookingRequest(id, 7)))).andExpect(status().isCreated());

        var result = mockMvc.perform(post("/api/bookings").header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(
                        new CreateBookingRequest(id, 2, hold.holdId())))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.seatNumbers[0]", is(9))).andReturn();
        long bookingId = objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/events/" + id + "/seats")).andExpect(jsonPath("$.booked.length()", is(9)));
        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/events/" + id + "/seats")).andExpect(jsonPath("$.booked.length()", is(7)));
        assertThat(seatHoldService.createHold(new CreateSeatHoldRequest(id, 2, numbers), bob).seatNumbers()).isEqualTo(numbers);
    }

    @Test
    void duplicateNumbersAreRejectedAndReleasedSeatsCanBeHeldAgain() throws Exception {
        var id = event.getId();
        mockMvc.perform(post("/api/holds").header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(
                        new CreateSeatHoldRequest(id, 2, List.of(1, 1))))).andExpect(status().isBadRequest());
        var request = new CreateSeatHoldRequest(id, 1, List.of(2));
        var hold = seatHoldService.createHold(request, alice);
        mockMvc.perform(post("/api/holds").header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict());
        seatHoldService.releaseHold(hold.holdId(), alice);
        assertThat(seatHoldService.createHold(request, bob).seatNumbers()).containsExactly(2);
    }

    @Test
    void concurrentHoldsCannotOverReserveSeats() throws Exception {
        int threads = 12;
        int seatsPerHold = 3; // 10 total seats -> at most 3 holds (9 seats) succeed
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger();
        AtomicInteger conflicted = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            User user = (i % 2 == 0) ? alice : bob;
            futures.add(executor.submit(() -> {
                ready.countDown();
                try {
                    start.await();
                    seatHoldService.createHold(new CreateSeatHoldRequest(event.getId(), seatsPerHold), user);
                    succeeded.incrementAndGet();
                } catch (ResponseStatusException ex) {
                    if (ex.getStatusCode() == HttpStatus.CONFLICT) {
                        conflicted.incrementAndGet();
                    } else {
                        throw ex;
                    }
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException(ex);
                }
            }));
        }

        ready.await();
        start.countDown();
        for (Future<?> future : futures) {
            future.get();
        }
        executor.shutdown();

        assertThat(succeeded.get()).isEqualTo(3);
        assertThat(conflicted.get()).isEqualTo(9);
        assertThat(seatHoldStore.getActiveHeldSeats(event.getId())).isEqualTo(9);
    }

    private SeatHoldResponse createHold(String token, Long eventId, int seats) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/holds")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateSeatHoldRequest(eventId, seats))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), SeatHoldResponse.class);
    }

    @Autowired private SimpMessagingTemplate broker;
    @Autowired private BookingService bookings;
    @Autowired private SeatMapService maps;
    @Autowired private TransactionTemplate transactions;

    @Test
    void seatChangesAreEventScopedAndOnlySentAfterCommit() {
        var channel = (SubscribableChannel) broker.getMessageChannel();
        var frames = new ArrayList<Message<?>>();
        MessageHandler listener = frames::add;
        channel.subscribe(listener);
        try {
            Long id = event.getId();
            var request = new CreateSeatHoldRequest(id, 1, List.of(2));
            var hold = seatHoldService.createHold(request, alice);
            assertThat(maps.read(id).nextExpiryInMs()).isBetween(1L, 300000L);
            seatHoldService.releaseHold(hold.holdId(), alice);
            assertThat(maps.read(id).nextExpiryInMs()).isNull();
            assertThat(frames).hasSize(2);

            var next = seatHoldService.createHold(request, alice);
            var book = new CreateBookingRequest(id, 1, next.holdId());
            transactions.executeWithoutResult(tx -> {
                bookings.createBooking(book, alice);
                assertThat(frames).hasSize(3);
                tx.setRollbackOnly();
            });
            assertThat(frames).hasSize(3);
            var booking = bookings.createBooking(book, alice);
            assertThat(frames).hasSize(4);
            bookings.cancelBooking(booking.id(), alice);
            bookings.cancelBooking(booking.id(), alice);
            assertThat(frames).hasSize(5);
            for (var frame : frames) {
                assertThat(SimpMessageHeaderAccessor.getDestination(frame.getHeaders()))
                        .isEqualTo("/topic/events/" + id + "/seats");
                assertThat(new String((byte[]) frame.getPayload(), java.nio.charset.StandardCharsets.UTF_8))
                        .isEqualTo("changed");
            }
        } finally {
            channel.unsubscribe(listener);
        }
    }
}
