package com.bookit.backend.service;

import com.bookit.backend.config.RedisProperties;
import com.bookit.backend.dto.CreateSeatHoldRequest;
import com.bookit.backend.dto.SeatHoldResponse;
import com.bookit.backend.hold.SeatHoldRecord;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.model.Event;
import com.bookit.backend.model.Role;
import com.bookit.backend.model.User;
import com.bookit.backend.realtime.SeatChange;
import com.bookit.backend.repository.EventRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SeatHoldService {

    private final EventRepository eventRepository;
    private final SeatHoldStore seatHoldStore;
    private final RedisProperties redisProperties;
    private final SeatMapService seatMaps;
    private final Clock clock;
    private final ApplicationEventPublisher changes;

    public SeatHoldService(
            EventRepository eventRepository,
            SeatHoldStore seatHoldStore,
            RedisProperties redisProperties,
            SeatMapService seatMaps, Clock clock, ApplicationEventPublisher changes) {
        this.changes = changes;
        this.seatMaps = seatMaps;
        this.eventRepository = eventRepository;
        this.seatHoldStore = seatHoldStore;
        this.redisProperties = redisProperties;
        this.clock = clock;
    }

    @Transactional
    public SeatHoldResponse createHold(CreateSeatHoldRequest request, User currentUser) {
        Event event = eventRepository.findByIdForUpdate(request.eventId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Event not found with id: " + request.eventId()));

        if (event.getEventDate().isBefore(LocalDateTime.now(clock))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Cannot hold seats for a past event");
        }

        var numbers = request.seatNumbers();
        if (numbers == null) {
            numbers = seatMaps.assignAvailable(event, request.seats(), null);
        } else {
            seatMaps.validate(event, request.seats(), numbers, null);
        }
        var pricing = SeatPricing.forEvent(event);
        if (request.expectedSubtotalPaise() != null && request.expectedSubtotalPaise() != pricing.subtotal(numbers)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ticket prices changed. Review the updated subtotal.");
        }
        Duration ttl = redisProperties.getSeatHoldTtl();
        Instant expiresAt = clock.instant().plus(ttl);
        SeatHoldRecord hold = new SeatHoldRecord(
                UUID.randomUUID().toString(),
                event.getId(),
                currentUser.getId(),
                request.seats(),
                expiresAt, numbers, pricing
        );

        boolean created = seatHoldStore.tryCreateHold(hold, event.getAvailableSeats(), ttl);
        if (!created) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Not enough available seats to hold");
        }
        changes.publishEvent(new SeatChange(event.getId()));
        return SeatHoldResponse.from(hold);
    }

    public SeatHoldResponse getHold(String holdId, User currentUser) {
        SeatHoldRecord hold = seatHoldStore.getHold(holdId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Seat hold not found or expired: " + holdId));
        assertCanAccess(hold, currentUser);
        return SeatHoldResponse.from(hold);
    }

    public void releaseHold(String holdId, User currentUser) {
        SeatHoldRecord hold = seatHoldStore.getHold(holdId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Seat hold not found or expired: " + holdId));
        assertCanAccess(hold, currentUser);
        if (seatHoldStore.releaseHold(hold.holdId(), hold.eventId())) {
            changes.publishEvent(new SeatChange(hold.eventId()));
        }
    }

    private static void assertCanAccess(SeatHoldRecord hold, User currentUser) {
        boolean isOwner = hold.userId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You do not have permission to access this seat hold");
        }
    }
}
