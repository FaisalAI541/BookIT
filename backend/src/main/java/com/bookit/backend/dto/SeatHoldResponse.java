package com.bookit.backend.dto;

import java.util.List;
import com.bookit.backend.hold.SeatHoldRecord;
import java.time.Instant;

public record SeatHoldResponse(
        String holdId,
        Long eventId,
        Long userId,
        Integer seats,
        Instant expiresAt,
        List<Integer> seatNumbers,
        com.bookit.backend.service.SeatPricing pricing
) {
    public static SeatHoldResponse from(SeatHoldRecord record) {
        return new SeatHoldResponse(
                record.holdId(),
                record.eventId(),
                record.userId(),
                record.seats(),
                record.expiresAt(), record.seatNumbers(), record.pricing()
        );
    }
}
