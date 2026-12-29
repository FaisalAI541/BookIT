package com.bookit.backend.dto;

import jakarta.validation.constraints.Size;
import java.util.List;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CreateSeatHoldRequest(
        @NotNull(message = "Event ID is required") Long eventId,
        @NotNull(message = "Seats is required")
        @Min(value = 1, message = "At least 1 seat must be held")
        Integer seats,
        @Size(min = 1, max = 10) List<@NotNull @Min(1) Integer> seatNumbers,
        @Min(0) Long expectedSubtotalPaise
) {
    public CreateSeatHoldRequest(Long eventId, Integer seats, List<Integer> numbers) {
        this(eventId, seats, numbers, null);
    }

    public CreateSeatHoldRequest(Long eventId, Integer seats) {
        this(eventId, seats, null);
    }
}
