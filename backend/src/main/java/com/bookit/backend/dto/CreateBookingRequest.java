package com.bookit.backend.dto;

import jakarta.validation.constraints.Size;
import java.util.List;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CreateBookingRequest(
        @NotNull(message = "Event ID is required") Long eventId,
        @NotNull(message = "Seats is required")
        @Min(value = 1, message = "At least 1 seat must be booked")
        Integer seats,
        String holdId,
        @Size(min = 1, max = 10) List<@NotNull @Min(1) Integer> seatNumbers
) {
    public CreateBookingRequest(Long eventId, Integer seats, String holdId) {
        this(eventId, seats, holdId, null);
    }

    public CreateBookingRequest(Long eventId, Integer seats) {
        this(eventId, seats, null);
    }
}
