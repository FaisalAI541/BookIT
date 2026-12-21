package com.bookit.backend.controller;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.dto.CreateEventRequest;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.security.JwtService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class EventSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private EventCache eventCache;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    private String userToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        eventRepository.deleteAll();
        userRepository.deleteAll();
        eventCache.evictAll();

        User regularUser = userRepository.save(new User(
                "Regular User",
                "user@example.com",
                passwordEncoder.encode("Password123!"),
                Role.USER
        ));
        User adminUser = userRepository.save(new User(
                "Admin User",
                "admin@example.com",
                passwordEncoder.encode("Password123!"),
                Role.ADMIN
        ));

        userToken = jwtService.generateToken(regularUser);
        adminToken = jwtService.generateToken(adminUser);
    }

    @Test
    void cinemaSlotCannotBeSoldTwiceButOtherScreensRemainIndependent() throws Exception {
        var start = LocalDateTime.now().plusDays(2).withNano(0);
        var expected = new int[] {201, 409, 201, 400};
        for (int i = 0; i < expected.length; i++) {
            var screening = new com.bookit.backend.model.Screening("orbit", "English", "2D",
                    i == 2 ? "Screen 2" : "Screen 1", null, null);
            var payload = new CreateEventRequest("Orbit", "", i == 3 ? "Lumen" : "Lumen, Mumbai",
                    start, 100, BigDecimal.TEN, "MOVIE", screening);
            mockMvc.perform(post("/api/events")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(payload)))
                    .andExpect(status().is(expected[i]));
        }
        mockMvc.perform(get("/api/events")).andExpect(jsonPath("$", hasSize(2)));
    }

    @Test
    void healthAndEventReadEndpointsArePublic() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")));

        mockMvc.perform(get("/api/events"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(get("/api/events/999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void eventCreationAndDeletionRequireAdminRole() throws Exception {
        CreateEventRequest request = new CreateEventRequest(
                "Spring Boot Live",
                "Workshop",
                "Bengaluru Tech Hub",
                LocalDateTime.now().plusDays(10),
                100,
                new BigDecimal("499.00")
        );
        String payload = objectMapper.writeValueAsString(request);

        mockMvc.perform(post("/api/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));

        mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)));

        MvcResult created = mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title", is("Spring Boot Live")))
                .andReturn();

        Long eventId = objectMapper.readTree(created.getResponse().getContentAsString())
                .get("id")
                .asLong();

        mockMvc.perform(get("/api/events/" + eventId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(eventId.intValue())));

        mockMvc.perform(delete("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void corsPreflightAllowsConfiguredOriginAndBlocksOthers() throws Exception {
        mockMvc.perform(options("/api/events")
                        .header(HttpHeaders.ORIGIN, "http://localhost:3000")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:3000"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));

        mockMvc.perform(options("/api/events")
                        .header(HttpHeaders.ORIGIN, "https://evil.example.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }
}
