package com.bookit.backend.alerts;

import com.bookit.backend.model.Event;
import com.bookit.backend.pricing.PriceChange;
import com.bookit.backend.repository.EventRepository;
import java.time.*;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class PriceAlertService {
    record Item(Long id, Long eventId, String title, String venue, LocalDateTime eventDate,
                long targetPaise, long currentPaise, Long matchedPaise, Instant matchedAt, boolean seen) {}
    record Dashboard(List<Item> items, boolean emailEnabled) {}

    private final PriceAlerts alerts;
    private final EventRepository events;
    private final Clock clock;
    private final boolean emailEnabled;

    PriceAlertService(PriceAlerts alerts, EventRepository events, Clock clock,
                      @Value("${app.mail.enabled:false}") boolean emailEnabled) {
        this.alerts = alerts;
        this.events = events;
        this.clock = clock;
        this.emailEnabled = emailEnabled;
    }

    private boolean upcoming(Event event) {
        return event.getEventDate().atZone(ZoneId.systemDefault()).toInstant().isAfter(clock.instant());
    }

    @Transactional(readOnly = true)
    public Dashboard mine(Long userId) {
        var now = LocalDateTime.ofInstant(clock.instant(), ZoneId.systemDefault());
        var items = alerts.dashboard(userId, now).stream()
                .map(row -> item(row.getAlert(), row.getShow()))
                .toList();
        return new Dashboard(items, emailEnabled);
    }

    private Item item(PriceAlert a, Event event) {
        return new Item(a.id, event.getId(), event.getTitle(), event.getVenue(), event.getEventDate(),
                a.targetPaise, event.currentPricePaise(), a.matchedPaise, a.matchedAt, a.seen);
    }

    @Transactional
    public Item watch(Long userId, Long eventId, long target) {
        var event = events.findByIdForUpdate(eventId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!upcoming(event) || target <= 0 || target >= event.currentPricePaise()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Choose a lower positive target for an upcoming show");
        }
        var alert = alerts.findByUserIdAndEventIdAndWatchingTrue(userId, eventId)
                .orElseGet(() -> new PriceAlert(userId, eventId, target));
        alert.targetPaise = target;
        return item(alerts.save(alert), event);
    }

    // The same event lock serializes rule edits, inventory changes and subscriptions.
    // This bulk update commits with the price, including short drops between Kafka polls.
    @EventListener
    public void priceChanged(PriceChange change) {
        if (change.currentPaise() >= change.previousPaise()) return;
        var event = events.findById(change.eventId()).orElseThrow();
        if (!upcoming(event)) return;
        var now = clock.instant();
        alerts.match(change.eventId(), change.currentPaise(), now, emailEnabled ? now : null);
    }

    @Transactional
    public void read(Long owner, Long id) {
        if (alerts.markRead(owner, id) == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    @Transactional
    public void remove(Long owner, Long id) {
        if (alerts.remove(owner, id) == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
