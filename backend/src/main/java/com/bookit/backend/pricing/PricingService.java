package com.bookit.backend.pricing;

import com.bookit.backend.cache.CacheInvalidation;
import com.bookit.backend.cache.EventCache;
import com.bookit.backend.model.DemandRule;
import com.bookit.backend.model.Event;
import com.bookit.backend.realtime.SeatChange;
import com.bookit.backend.repository.EventRepository;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class PricingService {
    record Report(DemandRule rule, long originalPaise, long currentPaise,
                  int occupied, int capacity, List<PriceChange> history) {}

    private final EventRepository events;
    private final PriceHistoryRepository history;
    private final EventCache cache;
    private final ApplicationEventPublisher changes;

    PricingService(EventRepository events, PriceHistoryRepository history,
                   EventCache cache, ApplicationEventPublisher changes) {
        this.events = events;
        this.history = history;
        this.cache = cache;
        this.changes = changes;
    }

    // Persist in the originating transaction so rollbacks also remove history.
    @EventListener
    public void recordChange(PriceChange change) {
        history.save(new PriceHistory(change));
    }

    @Transactional(readOnly = true)
    public Report get(Long id) {
        return report(events.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND)));
    }

    @Transactional
    public Report configure(Long id, DemandRule rule) {
        if (rule.over30() > rule.over60() || rule.over60() > rule.over80() || rule.over80() > rule.over95()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Prices must increase or stay level");
        }
        Event event = events.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!event.getDemandRule().equals(rule)) {
            long before = event.currentPricePaise();
            event.setDemandRule(rule);
            changes.publishEvent(PriceChange.of(event, before, "CONFIGURATION"));
            CacheInvalidation.evictEventAfterCommit(cache, id);
            changes.publishEvent(new SeatChange(id));
        }
        return report(event);
    }

    private Report report(Event event) {
        return new Report(event.getDemandRule(), event.getPrice().movePointRight(2).longValueExact(),
                event.currentPricePaise(), event.getTotalSeats() - event.getAvailableSeats(),
                event.getTotalSeats(), history.latest(event.getId()).reversed());
    }
}
