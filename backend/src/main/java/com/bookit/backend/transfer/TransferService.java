package com.bookit.backend.transfer;

import com.bookit.backend.model.*;
import com.bookit.backend.repository.*;
import java.time.*;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static com.bookit.backend.transfer.TicketTransfer.State.*;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.CONFLICT;

@Service
public class TransferService {
    enum Action { ACCEPT, DECLINE, WITHDRAW }
    record Changed(Long id) {}
    record Item(Long id, Long bookingId, String title, LocalDateTime eventDate, int seats,
                boolean incoming, String counterpart, TicketTransfer.State state,
                Instant createdAt, Instant expiresAt, Instant resolvedAt) {}

    private final BookingRepository bookings;
    private final UserRepository users;
    private final Transfers transfers;
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final boolean mail;

    TransferService(BookingRepository bookings, UserRepository users, Transfers transfers, Clock clock,
                    ApplicationEventPublisher events, @Value("${app.mail.enabled:false}") boolean mail) {
        this.bookings = bookings;
        this.users = users;
        this.transfers = transfers;
        this.clock = clock;
        this.events = events;
        this.mail = mail;
    }

    @Transactional(readOnly = true)
    public List<Item> history(Long user) {
        Instant now = clock.instant();
        return transfers.history(user).stream().map(row -> {
            var t = row.getTransfer();
            boolean incoming = t.recipientId.equals(user);
            var state = t.state == PENDING && !now.isBefore(t.expiresAt) ? EXPIRED : t.state;
            return new Item(t.id, t.bookingId, row.getTitle(), row.getEventDate(), row.getSeats(), incoming,
                    incoming ? row.getSender() : row.getRecipient(), state, t.createdAt, t.expiresAt, t.resolvedAt);
        }).toList();
    }

    @Transactional
    public Long invite(Long bookingId, Long sender, String email) {
        var booking = lock(bookingId);
        if (!booking.getUser().getId().equals(sender)) throw new ResponseStatusException(NOT_FOUND);
        var recipient = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(u -> !u.getId().equals(sender))
                .orElseThrow(() -> new ResponseStatusException(BAD_REQUEST, "Choose another registered account"));
        var pending = transfers.findByBookingIdAndState(bookingId, PENDING);
        var now = clock.instant();
        var start = check(booking, now);
        pending.ifPresent(t -> {
            if (now.isBefore(t.expiresAt)) throw new ResponseStatusException(CONFLICT);
            finish(t, EXPIRED, now);
            transfers.flush(); // Release the pending slot before the identity insert.
        });
        var deadline = now.plus(Duration.ofHours(24));
        var t = transfers.save(new TicketTransfer(bookingId, sender, recipient.getId(), now,
                start.isBefore(deadline) ? start : deadline));
        notifyChange(t, now);
        return t.id;
    }

    @Transactional
    public void decide(Long id, Long actor, Action action) {
        // Project only the ID before locking. Always lock booking before transfer.
        var booking = lock(transfers.bookingFor(id, actor).orElseThrow(() -> new ResponseStatusException(NOT_FOUND)));
        var t = transfers.findOneById(id).orElseThrow();
        var now = clock.instant();
        if (!(action == Action.WITHDRAW ? t.senderId : t.recipientId).equals(actor))
            throw new ResponseStatusException(NOT_FOUND);
        if (t.state != PENDING || !now.isBefore(t.expiresAt) || !booking.getUser().getId().equals(t.senderId))
            throw new ResponseStatusException(CONFLICT);
        if (action == Action.ACCEPT) {
            check(booking, now);
            booking.transferTo(users.getReferenceById(actor));
        }
        finish(t, switch (action) {
            case ACCEPT -> ACCEPTED;
            case DECLINE -> DECLINED;
            case WITHDRAW -> WITHDRAWN;
        }, now);
    }

    private Booking lock(Long id) {
        return bookings.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    private Instant check(Booking booking, Instant now) {
        var start = booking.getEvent().getEventDate().atZone(ZoneId.systemDefault()).toInstant();
        if (!now.isBefore(start) || booking.getStatus() != BookingStatus.CONFIRMED
                || booking.getCheckedInAt() != null || bookings.paymentBlocksEntry(booking.getId()))
            throw new ResponseStatusException(CONFLICT, "Booking is no longer transferable");
        return start;
    }

    // Called in the same transaction while cancellation, check-in or refund holds the booking lock.
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void invalidate(Long bookingId) {
        transfers.findByBookingIdAndState(bookingId, PENDING).ifPresent(t -> {
            var now = clock.instant();
            finish(t, now.isBefore(t.expiresAt) ? INVALIDATED : EXPIRED, now);
        });
    }

    @Scheduled(fixedDelayString = "${app.transfers.poll-ms:60000}")
    @Transactional
    public void expire() {
        var now = clock.instant();
        for (var id : transfers.expired(PENDING, now)) {
            transfers.findOneById(id).filter(t -> t.state == PENDING).ifPresent(t -> finish(t, EXPIRED, now));
        }
    }

    private void finish(TicketTransfer t, TicketTransfer.State state, Instant now) {
        t.state = state;
        t.resolvedAt = now;
        notifyChange(t, now);
    }

    private void notifyChange(TicketTransfer t, Instant now) {
        if (mail) {
            t.mailDue = now;
            t.attempts = 0;
            events.publishEvent(new Changed(t.id));
        }
    }
}
