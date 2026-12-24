package com.bookit.backend.payment;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bookit.backend.dto.CreateSeatHoldRequest;
import com.bookit.backend.hold.InMemorySeatHoldStore;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.*;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.SeatHoldService;
import com.bookit.backend.service.EntryService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:checkout;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "app.booking.legacy-direct=false", "app.payments.mode=razorpay",
        "RAZORPAY_KEY_ID=rzp_test_example", "RAZORPAY_KEY_SECRET=example",
        "RAZORPAY_WEBHOOK_SECRET=webhook-example"
})
@AutoConfigureMockMvc
class CheckoutIntegrationTest {
    @Autowired CheckoutService service;
    @Autowired EntryService entry;
    @Autowired SeatHoldService holds;
    @Autowired UserRepository users;
    @Autowired Payments payments;
    @Autowired BookingRepository bookings;
    @Autowired EventRepository events;
    @Autowired InMemorySeatHoldStore store;
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper mapper;
    @MockitoSpyBean RazorpayGateway gateway;
    User owner;
    Event event;
    String id;

    @BeforeEach
    void createReservation() {
        store.clear();
        payments.deleteAll();
        bookings.deleteAll();
        events.deleteAll();
        users.deleteAll();
        owner = users.save(new User("Buyer", "buyer@example.org", "unused", Role.USER));
        event = events.save(new Event("Orbit", "", "Cinema, Mumbai", LocalDateTime.now().plusDays(2),
                100, new BigDecimal("250.00"), "MOVIE"));
        id = holds.createHold(new CreateSeatHoldRequest(event.getId(), 2, List.of(1,2)), owner).holdId();
        doReturn("order_123").when(gateway).order(any());
    }

    private String sign(String secret, String text) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    }

    private void provider(String state, long amount, long refunded) {
        var reply = mapper.readTree("""
            [{"id":"pay_1","order_id":"order_123","currency":"INR","amount":%d,
              "status":"%s","captured":true,"amount_refunded":%d}]
            """.formatted(amount,state,refunded));
        doReturn(reply).when(gateway).payments("order_123");
    }

    @Test
    void quoteIsOwnedAndOrderCannotBeRepricedOrBypassed() throws Exception {
        var other = users.save(new User("Other", "other@example.org", "unused", Role.USER));
        assertThatThrownBy(() -> service.quote(id, null, other)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.quote(id, "INVALID", owner)).isInstanceOf(ResponseStatusException.class);
        var quote = service.quote(id, "book10", owner);
        assertThat(quote.total()).isEqualTo(49720);
        assertThatThrownBy(() -> service.start(id, 1, owner)).isInstanceOf(ResponseStatusException.class);
        service.start(id, 49720, owner);
        assertThatThrownBy(() -> service.quote(id, "", owner)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.simulate(id, true, owner)).isInstanceOf(ResponseStatusException.class);
        mvc.perform(post("/api/bookings").header("Authorization","Bearer " + jwt.generateToken(owner))
                .contentType(MediaType.APPLICATION_JSON).content("{\"eventId\":" + event.getId() + ",\"seats\":2}"))
                .andExpect(status().isPaymentRequired());
        assertThat(bookings.count()).isZero();
    }

    @Test
    void mixedRowsSettleAtQuotedPrices() {
        var mixed = holds.createHold(new CreateSeatHoldRequest(event.getId(), 3, List.of(3, 33, 73)), owner).holdId();
        var quote = service.quote(mixed, "BOOK10", owner);
        assertThat(quote.subtotal()).isEqualTo(93750);
        assertThat(quote.discount()).isEqualTo(9375);
        assertThat(quote.total()).isEqualTo(91455);
        assertThat(quote.breakdown()).isEqualTo("1 × Regular ₹250.00 · 1 × Premium ₹312.50 · 1 × VIP ₹375.00");
        service.start(mixed, quote.total(), owner);
        provider("captured", quote.total(), 0);
        var paid = service.check(mixed, owner, null, null);
        assertThat(paid.state()).isEqualTo("CONFIRMED");
        assertThat(bookings.findById(paid.bookingId()).orElseThrow().getTotalPrice()).isEqualByComparingTo("914.55");
        assertThat(service.history(owner).getFirst().breakdown()).isEqualTo(quote.breakdown());
    }

    @Test
    void verifyCaptureReplayAndRefund() throws Exception {
        long total = service.quote(id, null, owner).total();
        service.start(id, total, owner);
        assertThatThrownBy(() -> service.check(id, owner, "pay_1", "invalid")).isInstanceOf(ResponseStatusException.class);
        provider("captured", total-1, 0);
        assertThat(service.check(id, owner, null, null).bookingId()).isNull();
        provider("authorized",total,0);
        assertThat(service.check(id, owner, null, null).bookingId()).isNull();
        provider("captured",total,0);
        var paid = service.check(id, owner, "pay_1", sign("example","order_123|pay_1"));
        assertThat(paid.state()).isEqualTo("CONFIRMED");
        String body = "{\"payload\":{\"payment\":{\"entity\":{\"order_id\":\"order_123\"}}}}";
        mvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                .header("X-Razorpay-Signature","bad").content(body)).andExpect(status().isBadRequest());
        mvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                .header("X-Razorpay-Signature",sign("webhook-example",body)).content(body)).andExpect(status().isOk());
        assertThat(bookings.count()).isOne();
        assertThat(bookings.findById(paid.bookingId()).orElseThrow().getTotalPrice()).isEqualByComparingTo("547.20");
        assertThat(store.getHold(id)).isEmpty();
        provider("refunded", total, total);
        String refund = "{\"payload\":{\"refund\":{\"entity\":{\"payment_id\":\"pay_1\"}}}}";
        mvc.perform(post("/api/payments/webhook").contentType(MediaType.APPLICATION_JSON)
                .header("X-Razorpay-Signature",sign("webhook-example",refund)).content(refund)).andExpect(status().isOk());
        assertThat(service.history(owner).getFirst().state()).isEqualTo("REFUNDED");
        assertThat(events.findById(event.getId()).orElseThrow().getAvailableSeats()).isEqualTo(100);
    }

    private Long captureBooking() {
        long total = service.quote(id, null, owner).total();
        service.start(id, total, owner);
        provider("captured", total, 0);
        return service.check(id, owner, null, null).bookingId();
    }

    @Test
    void partialRefundStopsPreviouslyIssuedPass() {
        var staff = users.save(new User("Gate", "staff@example.org", "unused", Role.STAFF));
        Long booking = captureBooking();
        var code = entry.issue(booking, owner).code();
        long total = service.history(owner).getFirst().total();
        provider("captured", total, 100);
        service.webhook("order_123");
        assertThat(entry.issue(booking, owner).code()).isNull();
        assertThat(entry.scan(event.getId(), code, staff).state()).isEqualTo(EntryService.State.PAYMENT_REVIEW);
        provider("refunded", total, total);
        service.webhook("order_123");
        assertThat(entry.scan(event.getId(), code, staff).state()).isEqualTo(EntryService.State.CANCELLED);
    }

    @Test
    void providerRefundAfterEntryDoesNotResellUsedSeats() {
        var staff = users.save(new User("Gate", "staff@example.org", "unused", Role.STAFF));
        Long booking = captureBooking();
        var code = entry.issue(booking, owner).code();
        assertThat(entry.scan(event.getId(), code, staff).state()).isEqualTo(EntryService.State.ADMITTED);
        long total = service.history(owner).getFirst().total();
        provider("refunded", total, total);
        service.webhook("order_123");
        assertThat(service.history(owner).getFirst().state()).isEqualTo("REFUNDED");
        assertThat(events.findById(event.getId()).orElseThrow().getAvailableSeats()).isEqualTo(98);
        assertThat(entry.scan(event.getId(), code, staff).state()).isEqualTo(EntryService.State.ALREADY_USED);
    }

    @Test
    void paymentAfterReleaseNeedsRefundAndCannotCreateTicket() {
        long total = service.quote(id, null, owner).total();
        service.start(id,total,owner);
        holds.releaseHold(id,owner);
        provider("captured",total,0);
        service.webhook("order_123");
        assertThat(service.history(owner).getFirst().state()).isEqualTo("REFUND_REQUIRED");
        assertThat(bookings.count()).isZero();
    }

    @Test
    void analyticsRequiresAdminAndValidatesInclusiveDates() throws Exception {
        String url = "/api/admin/analytics";
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        var staff = users.save(new User("Gate", "staff@example.org", "unused", Role.STAFF));
        for (User user : List.of(owner, staff)) {
            mvc.perform(get(url).header("Authorization", "Bearer " + jwt.generateToken(user)))
                    .andExpect(status().isForbidden());
        }
        String auth = "Bearer " + jwt.generateToken(users.save(new User("Admin", "admin@example.org", "unused", Role.ADMIN)));
        for (String query : List.of("?days=0", "?from=2026-01-01", "?from=2026-01-02&to=2026-01-01",
                "?from=2025-01-01&to=2026-02-01")) {
            mvc.perform(get(url + query).header("Authorization", auth)).andExpect(status().isBadRequest());
        }
        mvc.perform(get(url + "?days=1").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.daily").isEmpty())
                .andExpect(jsonPath("$.shows").isEmpty());
    }

    @Test
    void analyticsTracksCurrentPaymentAndBookingStatesWithoutDoubleCounting() throws Exception {
        var admin = users.save(new User("Admin", "admin@example.org", "unused", Role.ADMIN));
        String auth = "Bearer " + jwt.generateToken(admin);
        Long booking = captureBooking();
        var date = bookings.findById(booking).orElseThrow().getCreatedAt().toLocalDate();
        String url = "/api/admin/analytics?from=" + date + "&to=" + date;
        mvc.perform(get(url).header("Authorization", auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.daily[0].date").value(date.toString()))
                .andExpect(jsonPath("$.daily[0].tickets").value(2))
                .andExpect(jsonPath("$.daily[0].confirmed").value(1))
                .andExpect(jsonPath("$.daily[0].revenuePaise").value(54720))
                .andExpect(jsonPath("$.shows[0].sold").value(2))
                .andExpect(jsonPath("$.shows[0].occupied").value(2))
                .andExpect(jsonPath("$.shows[0].capacity").value(100))
                .andExpect(jsonPath("$.payments.CONFIRMED").value(1));
        mvc.perform(get("/api/admin/analytics?from=2000-01-01&to=2000-01-01").header("Authorization", auth))
                .andExpect(jsonPath("$.daily").isEmpty()).andExpect(jsonPath("$.shows").isEmpty());
        mvc.perform(post("/api/bookings/" + booking + "/cancel").header("Authorization", auth))
                .andExpect(status().isOk());
        mvc.perform(get(url).header("Authorization", auth))
                .andExpect(jsonPath("$.daily[0].cancelled").value(1))
                .andExpect(jsonPath("$.daily[0].revenuePaise").value(0))
                .andExpect(jsonPath("$.shows").isEmpty())
                .andExpect(jsonPath("$.payments.REFUND_REQUIRED").value(1))
                .andExpect(jsonPath("$.payments.CONFIRMED").doesNotExist());
        provider("refunded", 54720, 54720);
        service.webhook("order_123");
        mvc.perform(get(url).header("Authorization", auth))
                .andExpect(jsonPath("$.payments.REFUNDED").value(1))
                .andExpect(jsonPath("$.payments.REFUND_REQUIRED").value(0));
    }
}
