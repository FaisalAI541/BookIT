package com.bookit.backend.pricing;

import com.bookit.backend.repository.EventRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class PriceInsightsController {
    record Point(long paise, Instant occurredAt) {}
    record Insights(long currentPaise, long lowestPaise, long averagePaise,
                    Long suggestedPaise, List<Point> points) {}

    private final EventRepository events;
    private final PriceHistoryRepository history;

    PriceInsightsController(EventRepository events, PriceHistoryRepository history) {
        this.events = events;
        this.history = history;
    }

    @GetMapping("/api/events/{id}/price-insights")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Insights get(@PathVariable Long id) {
        var event = events.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var changes = history.latestMovements(id).reversed();
        long current = event.currentPricePaise();
        long original = event.getPrice().movePointRight(2).longValueExact();
        var points = new ArrayList<Point>();
        // The opening price predates the first change in the window. Its start time is unknown.
        points.add(new Point(changes.isEmpty() ? current : changes.getFirst().previousPaise(), null));
        for (var change : changes) {
            points.add(new Point(change.currentPaise(), change.occurredAt()));
        }
        long lowest = points.stream().mapToLong(Point::paise).min().orElseThrow();
        long average = points.stream().map(point -> BigDecimal.valueOf(point.paise()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(points.size()), 0, RoundingMode.HALF_UP).longValueExact();
        Long target = original > 0 && original < current ? original : null;
        return new Insights(current, lowest, average, target, points);
    }
}
