package com.bookit.backend.service;

    import com.bookit.backend.dto.CreateEventRequest;
    import com.bookit.backend.dto.EventResponse;
    import com.bookit.backend.model.Event;
    import com.bookit.backend.repository.EventRepository;
    import java.util.List;
    import org.springframework.http.HttpStatus;
    import org.springframework.stereotype.Service;
    import org.springframework.transaction.annotation.Transactional;
    import org.springframework.web.server.ResponseStatusException;

    @Service
    public class EventService {

        private final EventRepository eventRepository;

        public EventService(EventRepository eventRepository) {
            this.eventRepository = eventRepository;
        }

        @Transactional
        public EventResponse createEvent(CreateEventRequest request) {
            Event event = new Event(
                    request.title(),
                    request.description(),
                    request.venue(),
                    request.eventDate(),
                    request.totalSeats(),
                    request.price()
            );
            Event saved = eventRepository.save(event);
            return EventResponse.from(saved);
        }

        @Transactional(readOnly = true)
        public List<EventResponse> getAllEvents() {
            return eventRepository.findAll()
                    .stream()
                    .map(EventResponse::from)
                    .toList();
        }

        @Transactional(readOnly = true)
        public EventResponse getEventById(Long id) {
            Event event = eventRepository.findById(id)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Event not found with id: " + id));
            return EventResponse.from(event);
        }

        @Transactional
        public void deleteEvent(Long id) {
            if (!eventRepository.existsById(id)) {
                throw new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Event not found with id: " + id);
            }
            eventRepository.deleteById(id);
        }
    }