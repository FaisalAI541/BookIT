package com.bookit.backend.service;

import com.bookit.backend.cache.EventCache;
import com.bookit.backend.dto.BookingResponse;
import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.hold.SeatHoldRecord;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.messaging.BookingEventMessage;
import com.bookit.backend.messaging.BookingEventPublisher;
import com.bookit.backend.messaging.BookingEventType;
import com.bookit.backend.model.Booking;
import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.model.Event;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.realtime.SeatChange;
import com.bookit.backend.pricing.PriceChange;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.transfer.TransferService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;
    private final SeatHoldStore seatHoldStore;
    private final EventCache eventCache;
    private final BookingEventPublisher bookingEventPublisher;
    private final SeatMapService seatMaps;
    private final TransferService transfers;
    private final Clock clock;
    private final ApplicationEventPublisher changes;

    public BookingService(
            BookingRepository bookingRepository,
            EventRepository eventRepository,
            UserRepository userRepository,
            SeatHoldStore seatHoldStore,
            EventCache eventCache,
            BookingEventPublisher bookingEventPublisher,
            SeatMapService seatMaps, Clock clock, ApplicationEventPublisher changes, TransferService transfers) {
        this.changes = changes;
        this.seatMaps = seatMaps;
        this.bookingRepository = bookingRepository;
        this.eventRepository = eventRepository;
        this.userRepository = userRepository;
        this.seatHoldStore = seatHoldStore;
        this.eventCache = eventCache;
        this.bookingEventPublisher = bookingEventPublisher;
        this.clock = clock;
        this.transfers = transfers;
    }

    @Transactional
    public BookingResponse createBooking(CreateBookingRequest request, User currentUser) {
        return createSettledBooking(request, currentUser, null);
    }

    @Transactional
    public BookingResponse createSettledBooking(CreateBookingRequest request, User currentUser, BigDecimal paidTotal) {
        Event event = eventRepository.findByIdForUpdate(request.eventId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Event not found with id: " + request.eventId()));

        if (event.getEventDate().isBefore(LocalDateTime.now())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Cannot book seats for a past event");
        }

        String holdId = request.holdId() == null ? null : request.holdId().trim();
        SeatHoldRecord validatedHold = null;

        if (holdId != null && !holdId.isEmpty()) {
            validatedHold = seatHoldStore.getHold(holdId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.CONFLICT, "Seat hold has expired or does not exist"));

            if (!validatedHold.userId().equals(currentUser.getId())) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "You do not have permission to use this seat hold");
            }
            if (!validatedHold.eventId().equals(request.eventId())
                    || !validatedHold.seats().equals(request.seats())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Seat hold does not match booking event or seat count");
            }
            if (event.getAvailableSeats() < request.seats()) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "Not enough available seats");
            }
        } else {
            int activeHeldSeats = seatHoldStore.getActiveHeldSeats(event.getId());
            int effectiveAvailable = Math.max(0, event.getAvailableSeats() - activeHeldSeats);
            if (effectiveAvailable < request.seats()) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "Not enough available seats");
            }
        }

        List<Integer> numbers = request.seatNumbers();
        if (validatedHold != null) {
            if (numbers != null && !numbers.equals(validatedHold.seatNumbers())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Seat selection differs from hold");
            }
            numbers = validatedHold.seatNumbers();
        }
        if (numbers == null) {
            numbers = seatMaps.assignAvailable(event, request.seats(), holdId);
        } else {
            seatMaps.validate(event, request.seats(), numbers, validatedHold == null ? null : holdId);
        }

        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "User account not found"));

        var pricing = validatedHold == null ? SeatPricing.forEvent(event)
                : validatedHold.pricing() == null ? SeatPricing.original(event) : validatedHold.pricing();
        BigDecimal totalPrice = BigDecimal.valueOf(pricing.subtotal(numbers), 2);
        long previous = event.currentPricePaise();
        event.setAvailableSeats(event.getAvailableSeats() - request.seats());
        if (previous != event.currentPricePaise()) changes.publishEvent(PriceChange.of(event, previous, "BOOKING"));

        Booking booking = new Booking(user, event, request.seats(), paidTotal == null ? totalPrice : paidTotal);
        booking.getSeatNumbers().addAll(numbers);
        Booking saved = bookingRepository.saveAndFlush(booking);
        BookingEventMessage createdEvent = BookingEventMessage.from(
                saved, BookingEventType.BOOKING_CREATED, clock.instant());

        if (validatedHold != null) {
            boolean consumed = seatHoldStore.releaseHold(validatedHold.holdId(), event.getId());
            if (!consumed) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "Seat hold has already been used or expired");
            }
            registerHoldRollbackAndPostCommit(validatedHold, event.getId(), createdEvent);
        } else {
            registerPostCommit(event.getId(), createdEvent);
        }

        changes.publishEvent(createdEvent);
        changes.publishEvent(new SeatChange(event.getId()));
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
        return cancel(bookingId, currentUser, false);
    }

    @Transactional
    public void recordRefund(Long bookingId, User owner) {
        cancel(bookingId, owner, true);
    }

    private BookingResponse cancel(Long bookingId, User currentUser, boolean providerRefund) {
        // Fetch only the event ID before locking. An entity loaded here could retain
        // stale check-in state in the persistence context while we wait for the lock.
        Long eventId = bookingRepository.eventIdForBooking(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
        Event event = eventRepository.findByIdForUpdate(eventId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Event not found"));
        Booking lockedBooking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Booking not found with id: " + bookingId));

        if (providerRefund) {
            if (!lockedBooking.getBuyerId().equals(currentUser.getId()))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        } else {
            assertCanAccess(lockedBooking, currentUser);
        }
        if (lockedBooking.getCheckedInAt() != null) {
            // A provider refund must still be recorded, but used seats cannot be resold.
            if (providerRefund) return BookingResponse.from(lockedBooking);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Already checked in");
        }
        if (lockedBooking.getStatus() == BookingStatus.CANCELLED) {
            return BookingResponse.from(lockedBooking);
        }

        long previous = event.currentPricePaise();
        event.setAvailableSeats(
                Math.min(event.getTotalSeats(), event.getAvailableSeats() + lockedBooking.getSeats()));
        if (previous != event.currentPricePaise()) changes.publishEvent(PriceChange.of(event, previous, "CANCELLATION"));
        transfers.invalidate(bookingId);
        lockedBooking.cancel(LocalDateTime.now(clock));
        BookingEventMessage cancelledEvent = BookingEventMessage.from(
                lockedBooking, BookingEventType.BOOKING_CANCELLED, clock.instant());
        registerPostCommit(event.getId(), cancelledEvent);
        changes.publishEvent(cancelledEvent);
        changes.publishEvent(new SeatChange(event.getId()));
        return BookingResponse.from(lockedBooking);
    }

    private void registerPostCommit(Long eventId, BookingEventMessage eventMessage) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    eventCache.evictEvent(eventId);
                    bookingEventPublisher.publish(eventMessage);
                }
            });
        } else {
            eventCache.evictEvent(eventId);
            bookingEventPublisher.publish(eventMessage);
        }
    }

    private void registerHoldRollbackAndPostCommit(
            SeatHoldRecord hold,
            Long eventId,
            BookingEventMessage eventMessage) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == TransactionSynchronization.STATUS_COMMITTED) {
                        eventCache.evictEvent(eventId);
                        bookingEventPublisher.publish(eventMessage);
                    } else {
                        seatHoldStore.restoreHold(hold);
                    }
                }
            });
        } else {
            eventCache.evictEvent(eventId);
            bookingEventPublisher.publish(eventMessage);
        }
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
