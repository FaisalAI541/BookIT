package com.bookit.backend.waitlist;

import com.bookit.backend.hold.SeatHoldRecord;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.model.Event;
import com.bookit.backend.realtime.SeatChange;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.service.SeatMapService;
import com.bookit.backend.service.SeatPricing;
import java.time.*;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WaitlistService {
    public record Status(Long eventId, String title, long position, String holdId, Instant expiresAt) {}

    private final WaitlistEntries entries;
    private final EventRepository events;
    private final SeatHoldStore holds;
    private final SeatMapService maps;
    private final ApplicationEventPublisher changes;
    private final Clock clock;

    WaitlistService(WaitlistEntries entries, EventRepository events, SeatHoldStore holds,
                    SeatMapService maps, ApplicationEventPublisher changes, Clock clock) {
        this.entries = entries;
        this.events = events;
        this.holds = holds;
        this.maps = maps;
        this.changes = changes;
        this.clock = clock;
    }

    private boolean started(Event event) {
        return !clock.instant().isBefore(event.getEventDate().atZone(ZoneId.systemDefault()).toInstant());
    }

    @Transactional(readOnly = true)
    public List<Status> mine(Long userId) {
        var result = new ArrayList<Status>();
        for (var row : entries.findByUserIdOrderById(userId)) {
            var event = events.findById(row.eventId).orElse(null);
            if (event == null || started(event)) continue;
            if (row.holdId != null && holds.getHold(row.holdId).isEmpty()) continue;
            result.add(status(row, event));
        }
        return result;
    }

    private Status status(WaitlistEntry row, Event event) {
        long position = row.holdId == null
                ? 1 + entries.countByEventIdAndHoldIdIsNullAndIdLessThan(row.eventId, row.id) : 0;
        return new Status(row.eventId, event.getTitle(), position, row.holdId, row.expiresAt);
    }

    @Transactional
    public Status join(Long eventId, Long userId) {
        var event = events.findByIdForUpdate(eventId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (started(event)) throw conflict("Show has started");
        var row = entries.findByEventIdAndUserId(eventId, userId).orElse(null);
        if (row != null) {
            if (row.holdId == null || holds.getHold(row.holdId).isPresent()) return status(row, event);
            entries.delete(row);
            entries.flush();
        }
        var active = holds.activeHolds(eventId);
        if (active.stream().anyMatch(h -> h.userId().equals(userId))) throw conflict("You already have a hold");
        if (event.getAvailableSeats() > active.stream().mapToInt(SeatHoldRecord::seats).sum()
                && !entries.existsByEventIdAndHoldIdIsNull(eventId)) {
            throw conflict("Tickets are available");
        }
        return status(entries.save(new WaitlistEntry(eventId, userId)), event);
    }

    @Transactional
    public void leave(Long eventId, Long userId) {
        if (events.findByIdForUpdate(eventId).isEmpty()) return;
        entries.findByEventIdAndUserId(eventId, userId).ifPresent(row -> {
            if (row.holdId != null) {
                holds.getHold(row.holdId).ifPresent(hold -> {
                    if (holds.releaseHold(row.holdId, eventId)) onRollback(() -> holds.restoreHold(hold));
                });
            }
            entries.delete(row);
            changes.publishEvent(new SeatChange(eventId));
        });
    }

    // All allocation paths serialize on the same event row, including normal checkout.
    @Transactional
    public void promote(Long eventId) {
        var event = events.findByIdForUpdate(eventId).orElse(null);
        if (event == null || started(event)) {
            entries.clearEvent(eventId);
            return;
        }
        var offers = entries.findByEventIdAndHoldIdIsNotNull(eventId);
        if (!offers.isEmpty()) {
            var active = new HashSet<String>();
            for (var hold : holds.activeHolds(eventId)) active.add(hold.holdId());
            for (var offer : offers) {
                if (!active.contains(offer.holdId)) entries.delete(offer);
            }
        }
        if (event.getAvailableSeats() == 0) return;
        var waiting = entries.findTop25ByEventIdAndHoldIdIsNullOrderById(eventId);
        if (waiting.isEmpty()) return;
        var seats = maps.availableForWaitlist(event, waiting.size());
        for (int i = 0; i < seats.size(); i++) {
            var row = waiting.get(i);
            var now = clock.instant();
            var ttl = Duration.between(now, event.getEventDate().atZone(ZoneId.systemDefault()).toInstant());
            if (ttl.toMillis() <= 0) break;
            if (ttl.compareTo(Duration.ofMinutes(10)) > 0) ttl = Duration.ofMinutes(10);
            var hold = new SeatHoldRecord(UUID.randomUUID().toString(), eventId, row.userId,
                    1, now.plus(ttl), List.of(seats.get(i)), SeatPricing.forEvent(event));
            if (!holds.tryCreateHold(hold, event.getAvailableSeats(), ttl)) break;
            onRollback(() -> holds.releaseHold(hold.holdId(), eventId));
            row.holdId = hold.holdId();
            row.expiresAt = hold.expiresAt();
            row.notifyAt = now;
        }
        if (!seats.isEmpty()) changes.publishEvent(new SeatChange(eventId));
    }

    private static void onRollback(Runnable undo) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) undo.run();
            }
        });
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
