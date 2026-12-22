package com.bookit.backend.dto;

import java.util.List;
import com.bookit.backend.model.Booking;
import com.bookit.backend.model.BookingStatus;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public record BookingResponse(
        Long id,
        Long userId,
        Long eventId,
        String eventTitle,
        String venue,
        LocalDateTime eventDate,
        Integer seats,
        BigDecimal totalPrice,
        BookingStatus status,
        LocalDateTime createdAt,
        LocalDateTime cancelledAt,
        java.time.Instant checkedInAt,
        List<Integer> seatNumbers
) {
    public static BookingResponse from(Booking booking) {
        return new BookingResponse(
                booking.getId(),
                booking.getUser().getId(),
                booking.getEvent().getId(),
                booking.getEvent().getTitle(),
                booking.getEvent().getVenue(),
                booking.getEvent().getEventDate(),
                booking.getSeats(),
                booking.getTotalPrice(),
                booking.getStatus(),
                booking.getCreatedAt(),
                booking.getCancelledAt(), booking.getCheckedInAt(),
                booking.getSeatNumbers().stream().sorted().toList()
        );
    }
}
