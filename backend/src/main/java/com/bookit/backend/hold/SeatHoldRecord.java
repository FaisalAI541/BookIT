package com.bookit.backend.hold;

import java.util.List;
import java.time.Instant;

public record SeatHoldRecord(
        String holdId,
        Long eventId,
        Long userId,
        Integer seats,
        Instant expiresAt,
        List<Integer> seatNumbers
) {
    public SeatHoldRecord(String id, Long eventId, Long userId, Integer seats, Instant expiresAt) {
        this(id, eventId, userId, seats, expiresAt, null);
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }
}
