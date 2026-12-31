package com.bookit.backend.pricing;

import com.bookit.backend.dto.*;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.*;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.*;
import com.bookit.backend.waitlist.WaitlistService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:pricing;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.waitlist.poll-ms=3600000"
})
@AutoConfigureMockMvc
class PricingIntegrationTest {
    private static final DemandRule RULE = new DemandRule(true, 110, 125, 140, 150);

    @Autowired PricingService pricing;
    @Autowired EventService catalog;
    @Autowired SeatMapService maps;
    @Autowired SeatHoldService holds;
    @Autowired BookingService bookings;
    @Autowired WaitlistService queue;
    @Autowired EventRepository events;
    @Autowired UserRepository users;
    @Autowired JwtService jwt;
    @Autowired MockMvc mvc;
    @Autowired TransactionTemplate tx;
    User buyer;
    Long id;

    private User user(Role role) {
        return users.save(new User("Buyer", UUID.randomUUID() + "@example.org", "unused", role));
    }

    @BeforeEach
    void setup() {
        buyer = user(Role.USER);
        var event = new Event("Live", "", "Hall", LocalDateTime.now().plusDays(2),
                10, new BigDecimal("500.00"));
        event.setAvailableSeats(7);
        id = events.save(event).getId();
    }

    @Test
    void thresholdsAreInclusiveAndRoundToPaise() {
        assertThat(List.of(30,31,60,61,80,81,95,96,100).stream().map(n -> RULE.percent(100,100-n)))
                .containsExactly(100,110,110,125,125,140,140,150,150);
        assertThat(RULE.percent(3, 2)).isEqualTo(110);
        assertThat(DemandRule.FIXED.percent(100, 0)).isEqualTo(100);
        var event = new Event("Film", "", "Cinema", LocalDateTime.now(), 100, new BigDecimal("10.05"));
        event.setAvailableSeats(69);
        event.setDemandRule(RULE);
        var tiers = SeatPricing.forEvent(event);
        assertThat(tiers.basePaise()).isEqualTo(1106);
        assertThat(tiers.subtotal(List.of(1, 40, 99))).isEqualTo(1106 + 1383 + 1659);
        event.setPrice(BigDecimal.ZERO);
        assertThat(SeatPricing.forEvent(event).subtotal(List.of(99))).isZero();
    }

    @Test
    void onlyAdminsCanConfigureAndRulesAreValidated() throws Exception {
        String url = "/api/admin/events/" + id + "/pricing";
        String admin = "Bearer " + jwt.generateToken(user(Role.ADMIN));
        String body = """
            {"enabled":true,"over30":110,"over60":125,"over80":140,"over95":150}
            """;
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(put(url).header("Authorization","Bearer " + jwt.generateToken(buyer))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        for (String bad : List.of("105","155","null")) {
            mvc.perform(put(url).header("Authorization", admin)
                    .contentType(MediaType.APPLICATION_JSON).content(body.replace("125", bad)))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(put(url).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.rule.enabled").value(true))
                .andExpect(jsonPath("$.history[0].reason").value("CONFIGURATION"));
        mvc.perform(get(url).header("Authorization",admin)).andExpect(jsonPath("$.rule.over60").value(125));
    }

    @Test
    void protectedFromHoldThroughPaymentAndCancellationLowersLiveFare() throws Exception {
        pricing.configure(id, RULE);
        var hold = holds.createHold(new CreateSeatHoldRequest(id, 1, List.of(1), 50000L), buyer);
        assertThat(catalog.getEventById(id).price()).isEqualByComparingTo("500");
        var sale = bookings.createBooking(new CreateBookingRequest(id, 1, null, List.of(2)), buyer);
        assertThat(sale.totalPrice()).isEqualByComparingTo("500");
        assertThat(catalog.getEventById(id).price()).isEqualByComparingTo("550");
        assertThat(maps.read(id).pricing().basePaise()).isEqualTo(55000);
        assertThatThrownBy(() -> holds.createHold(new CreateSeatHoldRequest(id, 1, List.of(3), 50000L), buyer))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("409");
        bookings.cancelBooking(sale.id(), buyer);
        assertThat(pricing.get(id).currentPaise()).isEqualTo(50000);
        assertThat(pricing.get(id).history()).extracting(PriceChange::reason)
                .containsExactly("CONFIGURATION","BOOKING","CANCELLATION");
        bookings.createBooking(new CreateBookingRequest(id, 1, null, List.of(2)), buyer);
        pricing.configure(id, new DemandRule(true, 120, 125, 140, 150));
        assertThat(pricing.get(id).currentPaise()).isEqualTo(60000);
        String path = "/api/payments/" + hold.holdId();
        String auth = "Bearer " + jwt.generateToken(buyer);
        mvc.perform(post(path + "/quote").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.subtotal").value(50000));
        mvc.perform(post(path + "/order?total=52360").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post(path + "/simulate?success=true").header("Authorization", auth))
                .andExpect(jsonPath("$.state").value("CONFIRMED")).andExpect(jsonPath("$.total").value(52360));
    }

    @Test
    void disablingDynamicPricingNotifiesInAppEvenWithoutEmail() throws Exception {
        pricing.configure(id, RULE);
        bookings.createBooking(new CreateBookingRequest(id, 1), buyer);
        String auth = "Bearer " + jwt.generateToken(buyer);
        mvc.perform(put("/api/price-alerts/events/" + id).header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"targetPaise\":50500}"))
                .andExpect(status().isOk());
        pricing.configure(id, DemandRule.FIXED);
        mvc.perform(get("/api/price-alerts").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.emailEnabled").value(false))
                .andExpect(jsonPath("$.items[0].matchedPaise").value(50000));
    }

    @Test
    void rollbackAndWaitlistHoldProtection() {
        tx.executeWithoutResult(status -> {
            pricing.configure(id, RULE);
            status.setRollbackOnly();
        });
        assertThat(pricing.get(id).history()).isEmpty();
        pricing.configure(id, RULE);
        var first = bookings.createBooking(new CreateBookingRequest(id, 1), buyer);
        bookings.createBooking(new CreateBookingRequest(id, 6), buyer);
        var next = user(Role.USER);
        queue.join(id, next.getId());
        bookings.cancelBooking(first.id(), buyer);
        queue.promote(id);
        String offer = queue.mine(next.getId()).getFirst().holdId();
        pricing.configure(id, DemandRule.FIXED);
        assertThat(holds.getHold(offer, next).pricing().basePaise()).isEqualTo(70000);
        assertThat(bookings.createBooking(new CreateBookingRequest(id, 1, offer), next).totalPrice())
                .isEqualByComparingTo("700");
    }

    @Test
    void publicInsightsIgnoreFlatEditsAndKeepAdminDetailsPrivate() throws Exception {
        String url = "/api/events/" + id + "/price-insights";
        mvc.perform(get("/api/events/99999999/price-insights")).andExpect(status().isNotFound());
        pricing.configure(id, RULE);
        mvc.perform(get(url)).andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(1))
                .andExpect(jsonPath("$.averagePaise").value(50000))
                .andExpect(jsonPath("$.suggestedPaise").doesNotExist());

        var sale = bookings.createBooking(new CreateBookingRequest(id, 1), buyer);
        mvc.perform(get(url)).andExpect(status().isOk())
                .andExpect(jsonPath("$.currentPaise").value(55000))
                .andExpect(jsonPath("$.lowestPaise").value(50000))
                .andExpect(jsonPath("$.averagePaise").value(52500))
                .andExpect(jsonPath("$.suggestedPaise").value(50000))
                .andExpect(jsonPath("$.points[0].paise").value(50000))
                .andExpect(jsonPath("$.points[0].occurredAt").doesNotExist())
                .andExpect(jsonPath("$.points[1].occurredAt").isString())
                .andExpect(jsonPath("$.points[1].occupied").doesNotExist())
                .andExpect(jsonPath("$.rule").doesNotExist());

        bookings.cancelBooking(sale.id(), buyer);
        mvc.perform(get(url)).andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(3))
                .andExpect(jsonPath("$.points[1].paise").value(55000))
                .andExpect(jsonPath("$.points[2].paise").value(50000))
                .andExpect(jsonPath("$.averagePaise").value(51667))
                .andExpect(jsonPath("$.suggestedPaise").doesNotExist());
    }
}
