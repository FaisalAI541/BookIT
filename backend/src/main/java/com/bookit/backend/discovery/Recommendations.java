package com.bookit.backend.discovery;

import com.bookit.backend.dto.EventResponse;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

final class Recommendations {
    record Pick(EventResponse event, Long bookmark) {}
    record Feed(List<Pick> picks, boolean personalized, boolean trending) {}
    private record Release(String title, String key) {}
    private record Signal(EventResponse event, int weight) {}
    private record Ranked(EventResponse event, int match, long sales) {}

    private static Release release(EventResponse event) {
        return new Release(event.title(), event.screening() == null
                ? "#" + event.id() : event.screening().releaseKey());
    }

    private static String city(EventResponse event) {
        String venue = event.venue();
        return venue.substring(venue.lastIndexOf(',') + 1).trim();
    }

    private static int similarity(EventResponse event, EventResponse other) {
        int points = event.category().equals(other.category()) ? 5 : 0;
        if (city(event).equalsIgnoreCase(city(other))) points += 3;
        BigDecimal tolerance = other.price().multiply(new BigDecimal("0.25"));
        if (points > 0 && event.price().subtract(other.price()).abs().compareTo(tolerance) <= 0) points++;
        return points;
    }

    static Feed rank(List<EventResponse> catalog, List<Long> booked, List<Long> viewed,
                     Map<Long, Long> sales, Long similarTo, LocalDateTime now, boolean trendingOnly) {
        var byId = catalog.stream().collect(Collectors.toMap(EventResponse::id, Function.identity()));
        Map<Release, Long> bookmarks = new HashMap<>();
        for (var event : catalog) bookmarks.merge(release(event), event.id(), Math::min);
        var excluded = new HashSet<Release>();
        var signals = new ArrayList<Signal>();
        for (Long id : booked) {
            var event = byId.get(id);
            if (event != null && excluded.add(release(event)) && signals.size() < 10) {
                signals.add(new Signal(event, 3));
            }
        }
        if (similarTo != null) {
            var source = byId.get(similarTo);
            if (source == null) return new Feed(List.of(), false, false);
            excluded.add(release(source));
            signals.clear();
            signals.add(new Signal(source, 1));
        } else if (trendingOnly) {
            signals.clear();
        } else {
            var seen = new HashSet<>(excluded);
            for (Long id : viewed) {
                var event = byId.get(id);
                if (event != null && seen.add(release(event))) signals.add(new Signal(event, 1));
            }
        }

        var candidates = new ArrayList<Ranked>();
        for (var event : catalog) {
            if (!event.eventDate().isAfter(now) || event.availableSeats() <= 0 || excluded.contains(release(event))) continue;
            int score = 0;
            for (var signal : signals) score += signal.weight() * similarity(event, signal.event());
            if (similarTo != null && score == 0) continue;
            candidates.add(new Ranked(event, score, sales.getOrDefault(event.id(), 0L)));
        }
        candidates.sort(Comparator.comparingInt(Ranked::match).reversed()
                .thenComparing(Comparator.comparingLong(Ranked::sales).reversed())
                .thenComparing(r -> r.event().eventDate()).thenComparing(r -> r.event().id()));
        var picks = new ArrayList<Pick>();
        for (var candidate : candidates) {
            var key = release(candidate.event());
            if (excluded.add(key)) picks.add(new Pick(candidate.event(), bookmarks.get(key)));
            if (picks.size() == 5) break;
        }
        return new Feed(picks, similarTo == null && candidates.stream().anyMatch(r -> r.match() > 0),
                candidates.stream().anyMatch(r -> r.sales() > 0));
    }
}
