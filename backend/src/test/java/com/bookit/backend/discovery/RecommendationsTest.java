package com.bookit.backend.discovery;

import com.bookit.backend.dto.EventResponse;
import com.bookit.backend.model.Screening;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RecommendationsTest {
    private final LocalDateTime now = LocalDateTime.of(2026, 12, 28, 10, 0);

    private EventResponse show(long id, String category, String city, int price) {
        boolean film = category.equals("MOVIE");
        var screening = film ? new Screening("orbit", "English", "2D", "Screen " + id, null, null) : null;
        return new EventResponse(id, film ? "Orbit" : "Live", "", "Hall, " + city, now.plusDays(id),
                20, 10, BigDecimal.valueOf(price), category, now, screening);
    }

    @Test
    void bookingOutweighsViewAndPriceBreaksCategoryAndCityTie() {
        var shows = List.of(show(1, "SPORTS", "Delhi", 100), show(2, "COMEDY", "Pune", 80),
                show(3, "SPORTS", "Delhi", 200), show(4, "SPORTS", "Delhi", 120));
        var feed = Recommendations.rank(shows, List.of(1L), List.of(2L), Map.of(2L, 500L), null, now, false);
        assertThat(feed.picks()).extracting(p -> p.event().id()).containsExactly(4L, 3L, 2L);
        assertThat(feed.personalized()).isTrue();
    }

    @Test
    void rankingGroupsScreeningsAndKeepsTheCatalogBookmark() {
        var shows = List.of(show(2, "MOVIE", "Mumbai", 100), show(1, "MOVIE", "Pune", 80));
        var feed = Recommendations.rank(shows, List.of(), List.of(), Map.of(2L, 3L), null, now, false);
        assertThat(feed.picks()).containsExactly(new Recommendations.Pick(shows.getFirst(), 1L));
        assertThat(Recommendations.rank(shows, List.of(), List.of(), Map.of(), 2L, now, false).picks()).isEmpty();
        assertThat(Recommendations.rank(shows, List.of(1L), List.of(), Map.of(), null, now, false).picks()).isEmpty();
    }
}
