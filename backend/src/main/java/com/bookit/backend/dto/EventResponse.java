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
            LocalDateTime createdAt,
            com.bookit.backend.model.Screening screening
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
                    BigDecimal.valueOf(event.currentPricePaise(), 2),
                    event.getCategory(),
                    event.getCreatedAt(),
                    event.getScreening()
            );
        }
    }
