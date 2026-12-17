package com.bookit.backend.service;

import com.bookit.backend.dto.BookingResponse;
import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.Booking;
import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.model.Event;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;

    public BookingService(
            BookingRepository bookingRepository,
            EventRepository eventRepository,
            UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.eventRepository = eventRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public BookingResponse createBooking(CreateBookingRequest request, User currentUser) {
        Event event = eventRepository.findByIdForUpdate(request.eventId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Event not found with id: " + request.eventId()));

        if (event.getEventDate().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Cannot book seats for a past event");
        }

        if (event.getAvailableSeats() < request.seats()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Not enough available seats");
        }

        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "User account not found"));

        event.setAvailableSeats(event.getAvailableSeats() - request.seats());
        BigDecimal totalPrice = event.getPrice().multiply(BigDecimal.valueOf(request.seats()));

        Booking booking = new Booking(user, event, request.seats(), totalPrice);
        Booking saved = bookingRepository.save(booking);
        return BookingResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(User currentUser) {
        return bookingRepository.findByUserIdWithDetails(currentUser.getId())
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingById(Long bookingId, User currentUser) {
        Booking booking = bookingRepository.findWithDetailsById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found with id: " + bookingId));
        assertCanAccess(booking, currentUser);
        return BookingResponse.from(booking);
    }

    @Transactional
    public BookingResponse cancelBooking(Long bookingId, User currentUser) {
        Booking summary = bookingRepository.findWithDetailsById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found with id: " + bookingId));
        assertCanAccess(summary, currentUser);

        if (summary.getStatus() == BookingStatus.CANCELLED) {
            return BookingResponse.from(summary);
        }

        // Always lock Event before Booking to maintain a consistent lock order and avoid deadlocks.
        Event event = eventRepository.findByIdForUpdate(summary.getEvent().getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Event not found with id: " + summary.getEvent().getId()));
        Booking lockedBooking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found with id: " + bookingId));

        if (lockedBooking.getStatus() == BookingStatus.CANCELLED) {
            return BookingResponse.from(lockedBooking);
        }

        event.setAvailableSeats(
                Math.min(event.getTotalSeats(), event.getAvailableSeats() + lockedBooking.getSeats()));
        lockedBooking.cancel(LocalDateTime.now());
        return BookingResponse.from(lockedBooking);
    }

    private static void assertCanAccess(Booking booking, User currentUser) {
        boolean isOwner = booking.getUser().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You do not have permission to access this booking");
        }
    }
}
