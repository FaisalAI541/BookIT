package com.bookit.backend.hold;

import java.time.Instant;

public record SeatHoldRecord(
        String holdId,
        Long eventId,
        Long userId,
        Integer seats,
        Instant expiresAt
) {
    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }
}
