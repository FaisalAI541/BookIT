package com.bookit.backend.controller;

import com.bookit.backend.dto.BookingResponse;
import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.User;
import com.bookit.backend.service.BookingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @org.springframework.beans.factory.annotation.Value("${app.booking.legacy-direct:false}")
    private boolean legacyDirect;

    @PostMapping
    public ResponseEntity<BookingResponse> createBooking(
            @Valid @RequestBody CreateBookingRequest request,
            @AuthenticationPrincipal User currentUser) {
        requireUser(currentUser);
        if (!legacyDirect) {
            throw new ResponseStatusException(HttpStatus.PAYMENT_REQUIRED, "Use the checkout flow");
        }
        BookingResponse created = bookingService.createBooking(request, requireUser(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/me")
    public List<BookingResponse> getMyBookings(@AuthenticationPrincipal User currentUser) {
        return bookingService.getMyBookings(requireUser(currentUser));
    }

    @GetMapping("/{id}")
    public BookingResponse getBookingById(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        return bookingService.getBookingById(id, requireUser(currentUser));
    }

    @PostMapping("/{id}/cancel")
    public BookingResponse cancelBooking(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser) {
        return bookingService.cancelBooking(id, requireUser(currentUser));
    }

    private static User requireUser(User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return currentUser;
    }
}
