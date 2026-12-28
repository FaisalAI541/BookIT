package com.bookit.backend.discovery;

import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.security.JwtService;
import com.bookit.backend.service.BookingService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:discovery;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class DiscoveryIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired BookingService bookings;
    @Autowired EventRepository events;
    @Autowired UserRepository users;
    private static final String FEED = "/api/recommendations";

    private User buyer() {
        return users.save(new User("Buyer", UUID.randomUUID() + "@example.org", "unused", Role.USER));
    }

    private Event show(String title, int day, String category, String city) {
        return events.save(new Event(title, "", "Venue, " + city, LocalDateTime.now().plusDays(day),
                20, BigDecimal.TEN, category));
    }

    @Test
    void tracksOnlySignedInViewsAndSeparatesSalesFromPersonalization() throws Exception {
        var owner = buyer();
        var other = buyer();
        String token = "Bearer " + jwt.generateToken(owner);
        var hit = show("Popular", 3, "SPORTS", "Delhi");
        var viewed = show("Standup", 5, "COMEDY", "Pune");
        var pick = show("Encore", 2, "COMEDY", "Pune");
        show("Yesterday", -1, "COMEDY", "Pune");
        var full = show("Full", 1, "COMEDY", "Pune");
        bookings.createBooking(new CreateBookingRequest(full.getId(), 20), buyer());
        bookings.createBooking(new CreateBookingRequest(hit.getId(), 3), other);
        String path = FEED + "/views/" + viewed.getId();
        mvc.perform(post(path)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).header("Authorization", token)).andExpect(status().isAccepted());
        mvc.perform(get(FEED)).andExpect(status().isOk())
                .andExpect(jsonPath("$.personalized").value(false))
                .andExpect(jsonPath("$.picks.length()").value(3))
                .andExpect(jsonPath("$.picks[0].event.title").value("Popular"));
        mvc.perform(get(FEED).header("Authorization", token))
                .andExpect(jsonPath("$.personalized").value(true))
                .andExpect(jsonPath("$.picks[0].event.title").value("Encore"));
        mvc.perform(get(FEED + "?trendingOnly=true").header("Authorization", token))
                .andExpect(jsonPath("$.picks[0].event.title").value("Popular"));
        mvc.perform(get(FEED + "?similarTo=" + viewed.getId()))
                .andExpect(jsonPath("$.picks.length()").value(1))
                .andExpect(jsonPath("$.picks[0].event.id").value(pick.getId()));
        bookings.createBooking(new CreateBookingRequest(viewed.getId(), 1), owner);
        mvc.perform(get(FEED).header("Authorization", token))
                .andExpect(jsonPath("$.picks.length()").value(2))
                .andExpect(jsonPath("$.picks[0].event.title").value("Encore"));
        mvc.perform(get(FEED).header("Authorization", "Bearer " + jwt.generateToken(other)))
                .andExpect(jsonPath("$.personalized").value(false))
                .andExpect(jsonPath("$.picks.length()").value(2));
    }
}
