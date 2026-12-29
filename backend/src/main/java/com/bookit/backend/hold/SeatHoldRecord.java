package com.bookit.backend.hold;

import com.bookit.backend.service.SeatPricing;
import java.util.List;
import java.time.Instant;

public record SeatHoldRecord(
        String holdId,
        Long eventId,
        Long userId,
        Integer seats,
        Instant expiresAt,
        List<Integer> seatNumbers,
        SeatPricing pricing
) {
    public SeatHoldRecord(String id, Long eventId, Long userId, Integer seats, Instant expiresAt) {
        this(id, eventId, userId, seats, expiresAt, null);
    }

    public SeatHoldRecord(String id, Long eventId, Long userId, Integer seats, Instant expiresAt, List<Integer> numbers) {
        this(id, eventId, userId, seats, expiresAt, numbers, null);
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }
}
