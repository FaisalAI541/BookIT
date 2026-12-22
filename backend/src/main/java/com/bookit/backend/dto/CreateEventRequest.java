package com.bookit.backend.dto;

    import jakarta.validation.constraints.DecimalMin;
    import jakarta.validation.constraints.Future;
    import jakarta.validation.constraints.Min;
    import jakarta.validation.constraints.NotBlank;
    import jakarta.validation.constraints.NotNull;
    import java.math.BigDecimal;
    import java.time.LocalDateTime;

public record CreateEventRequest(
        @NotBlank(message = "Title is required") String title,
        String description,
        @NotBlank(message = "Venue is required") String venue,
        @NotNull(message = "Event date is required") @Future(message = "Event date must be in the future") LocalDateTime eventDate,
        @NotNull(message = "Total seats is required") @Min(value = 1, message = "Total seats must be at least 1") Integer totalSeats,
        @NotNull(message = "Price is required") @DecimalMin(value = "0.00", message = "Price cannot be negative") BigDecimal price,
        String category,
        @jakarta.validation.Valid com.bookit.backend.model.Screening screening
) {
    public CreateEventRequest(
            String title,
            String description,
            String venue,
            LocalDateTime eventDate,
            Integer totalSeats,
            BigDecimal price) {
        this(title, description, venue, eventDate, totalSeats, price, "OTHER", null);
    }
}
