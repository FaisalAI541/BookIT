package com.bookit.backend.discovery;

import com.bookit.backend.model.User;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.service.EventService;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/recommendations")
class DiscoveryController {
    private final DiscoveryRepository bookings;
    private final EventRepository events;
    private final EventService catalog;
    private final DiscoveryStore store;
    private final Optional<ViewStream> stream;
    private final Clock clock;

    DiscoveryController(DiscoveryRepository bookings, EventRepository events, EventService catalog,
                        DiscoveryStore store, Optional<ViewStream> stream, Clock clock) {
        this.bookings = bookings;
        this.events = events;
        this.catalog = catalog;
        this.store = store;
        this.stream = stream;
        this.clock = clock;
    }

    @GetMapping
    Recommendations.Feed feed(@AuthenticationPrincipal User user,
                              @RequestParam(required = false) Long similarTo,
                              @RequestParam(defaultValue = "false") boolean trendingOnly) {
        var now = LocalDateTime.ofInstant(clock.instant(), ZoneId.systemDefault());
        return Recommendations.rank(catalog.getAllEvents(),
                user == null ? List.of() : bookings.booked(user.getId()),
                user == null || similarTo != null || trendingOnly ? List.of() : store.recent(user.getId()),
                store.sales(now), similarTo, now, trendingOnly);
    }

    @PostMapping("/views/{id}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void viewed(@AuthenticationPrincipal User user, @PathVariable Long id) {
        if (!events.existsById(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var view = new DiscoveryStore.View(user.getId(), id, clock.millis());
        stream.ifPresentOrElse(bus -> bus.publish(view), () -> store.record(view));
    }
}
