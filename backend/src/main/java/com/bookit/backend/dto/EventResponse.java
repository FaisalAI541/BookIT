package com.bookit.backend.dto;

    import com.bookit.backend.model.Event;
    import java.math.BigDecimal;
    import java.time.LocalDateTime;

    public record EventResponse(
            Long id,
            String title,
            String description,
            String venue,
            LocalDateTime eventDate,
            Integer totalSeats,
            Integer availableSeats,
            BigDecimal price,
            String category,
            LocalDateTime createdAt
    ) {
        public static EventResponse from(Event event) {
            return new EventResponse(
                    event.getId(),
                    event.getTitle(),
                    event.getDescription(),
                    event.getVenue(),
                    event.getEventDate(),
                    event.getTotalSeats(),
                    event.getAvailableSeats(),
                    event.getPrice(),
                    event.getCategory(),
                    event.getCreatedAt()
            );
        }
    }
