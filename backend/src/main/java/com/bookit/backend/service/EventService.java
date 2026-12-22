package com.bookit.backend.service;

import com.bookit.backend.cache.CacheInvalidation;
import com.bookit.backend.cache.EventCache;
import com.bookit.backend.dto.CreateEventRequest;
import com.bookit.backend.dto.EventResponse;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.model.Event;
import com.bookit.backend.repository.EventRepository;
import java.util.List;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EventService {

    private final EventRepository eventRepository;
    private final EventCache eventCache;
    private final SeatHoldStore seatHoldStore;

    public EventService(
            EventRepository eventRepository,
            EventCache eventCache,
            SeatHoldStore seatHoldStore) {
        this.eventRepository = eventRepository;
        this.eventCache = eventCache;
        this.seatHoldStore = seatHoldStore;
    }

    @Transactional
    public EventResponse createEvent(CreateEventRequest request) {
        Event event = new Event(
                request.title(),
                request.description(),
                request.venue(),
                request.eventDate(),
                request.totalSeats(),
                request.price(),
                request.category()
        );
        if (request.screening() != null) {
            if (!"MOVIE".equals(event.getCategory())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only movies can have screening details");
            }
            String venue = request.venue().trim();
            int separator = venue.lastIndexOf(',');
            if (separator < 1 || venue.substring(separator + 1).isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter the cinema and city separated by a comma");
            }
            event.setVenue(venue.substring(0, separator).trim() + ", " + venue.substring(separator + 1).trim());
            event.setScreening(request.screening());
        }
        Event saved;
        try {
            // The database arbitrates concurrent admin submissions for the same screen.
            saved = eventRepository.saveAndFlush(event);
        } catch (DataIntegrityViolationException ex) {
            if (ex.getCause() instanceof ConstraintViolationException violation
                    && violation.getConstraintName() != null
                    && violation.getConstraintName().toLowerCase(java.util.Locale.ROOT).contains("uk_screening_slot")) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This screen already has a show at that time");
            }
            throw ex;
        }
        CacheInvalidation.evictEventAfterCommit(eventCache, saved.getId());
        return EventResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<EventResponse> getAllEvents() {
        List<EventResponse> cachedEvents = eventCache.getAllEvents().orElseGet(() -> {
            List<EventResponse> loaded = eventRepository.findAll()
                    .stream()
                    .map(EventResponse::from)
                    .toList();
            eventCache.putAllEvents(loaded);
            return loaded;
        });
        return cachedEvents.stream()
                .map(this::withActiveHolds)
                .toList();
    }

    @Transactional(readOnly = true)
    public EventResponse getEventById(Long id) {
        EventResponse cachedEvent = eventCache.getEvent(id).orElseGet(() -> {
            Event event = eventRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Event not found with id: " + id));
            EventResponse loaded = EventResponse.from(event);
            eventCache.putEvent(loaded);
            return loaded;
        });
        return withActiveHolds(cachedEvent);
    }

    @Transactional
    public void deleteEvent(Long id) {
        if (!eventRepository.existsById(id)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Event not found with id: " + id);
        }
        eventRepository.deleteById(id);
        CacheInvalidation.evictEventAfterCommit(eventCache, id);
    }

    private EventResponse withActiveHolds(EventResponse event) {
        int heldSeats = seatHoldStore.getActiveHeldSeats(event.id());
        if (heldSeats <= 0) {
            return event;
        }
        int effectiveAvailable = Math.max(0, event.availableSeats() - heldSeats);
        return new EventResponse(
                event.id(),
                event.title(),
                event.description(),
                event.venue(),
                event.eventDate(),
                event.totalSeats(),
                effectiveAvailable,
                event.price(),
                event.category(),
                event.createdAt(),
                event.screening()
        );
    }
}
