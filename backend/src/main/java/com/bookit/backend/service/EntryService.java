package com.bookit.backend.service;

import com.bookit.backend.model.Booking;
import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.transfer.TransferService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EntryService {
    public enum State { VALID, ADMITTED, INVALID, WRONG_EVENT, CANCELLED, ALREADY_USED, EXPIRED, PAYMENT_REVIEW }
    public record Pass(State state, UUID code) {}
    public record Result(State state, Long bookingId, int seats, Instant checkedInAt) {
        static Result denied(State state) {
            return new Result(state, null, 0, null);
        }
    }

    private final BookingRepository bookings;
    private final TransferService transfers;
    private final Clock clock;

    public EntryService(BookingRepository bookings, Clock clock, TransferService transfers) {
        this.bookings = bookings;
        this.clock = clock;
        this.transfers = transfers;
    }

    @Transactional
    public Pass issue(Long id, User owner) {
        var booking = bookings.findByIdForUpdate(id)
                .filter(b -> b.getUser().getId().equals(owner.getId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        State state = status(booking);
        return new Pass(state, state == State.VALID ? booking.issueEntryCode() : null);
    }

    @Transactional
    public Result scan(Long eventId, UUID code, User staff) {
        var booking = bookings.findByEntryCode(code).orElse(null);
        if (booking == null) return Result.denied(State.INVALID);
        if (!booking.getEvent().getId().equals(eventId)) return Result.denied(State.WRONG_EVENT);
        State state = status(booking);
        if (state == State.ALREADY_USED) {
            return new Result(state, booking.getId(), 0, booking.getCheckedInAt());
        }
        if (state != State.VALID) return Result.denied(state);
        transfers.invalidate(booking.getId());
        booking.checkIn(clock.instant(), staff.getId());
        return new Result(State.ADMITTED, booking.getId(), booking.getSeats(), booking.getCheckedInAt());
    }

    private State status(Booking booking) {
        if (booking.getStatus() != BookingStatus.CONFIRMED) return State.CANCELLED;
        if (booking.getCheckedInAt() != null) return State.ALREADY_USED;
        // Events use server-local start times and do not yet store an end time.
        var close = booking.getEvent().getEventDate().atZone(ZoneId.systemDefault()).plusHours(6);
        if (!clock.instant().isBefore(close.toInstant())) return State.EXPIRED;
        if (bookings.paymentBlocksEntry(booking.getId())) return State.PAYMENT_REVIEW;
        return State.VALID;
    }
}
