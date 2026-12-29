package com.bookit.backend.pricing;

import com.bookit.backend.model.Event;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.Instant;

@Embeddable
public record PriceChange(@Column(name = "event_id") Long eventId, long previousPaise, long currentPaise,
                          int occupied, int percent, String reason, Instant occurredAt) {
    public static PriceChange of(Event event, long previous, String reason) {
        return new PriceChange(event.getId(), previous, event.currentPricePaise(),
                event.getTotalSeats() - event.getAvailableSeats(), event.demandPercent(), reason, Instant.now());
    }
}
