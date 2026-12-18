package com.bookit.backend.messaging;

import com.bookit.backend.model.Booking;
import com.bookit.backend.model.BookingStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BookingEventMessage(
        String messageId,
        BookingEventType eventType,
        Long bookingId,
        Long eventId,
        String eventTitle,
        Long userId,
        String userEmail,
        Integer seats,
        BigDecimal totalPrice,
        BookingStatus status,
        Instant occurredAt
) {
    public static BookingEventMessage from(Booking booking, BookingEventType eventType, Instant occurredAt) {
        return new BookingEventMessage(
                UUID.randomUUID().toString(),
                eventType,
                booking.getId(),
                booking.getEvent().getId(),
                booking.getEvent().getTitle(),
                booking.getUser().getId(),
                booking.getUser().getEmail(),
                booking.getSeats(),
                booking.getTotalPrice(),
                booking.getStatus(),
                occurredAt
        );
    }
}
