package com.bookit.backend.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CreateSeatHoldRequest(
        @NotNull(message = "Event ID is required") Long eventId,
        @NotNull(message = "Seats is required")
        @Min(value = 1, message = "At least 1 seat must be held")
        Integer seats
) {
}
