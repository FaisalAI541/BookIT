package com.bookit.backend.controller;

    import com.bookit.backend.dto.CreateEventRequest;
    import com.bookit.backend.dto.EventResponse;
    import com.bookit.backend.service.EventService;
    import jakarta.validation.Valid;
    import java.util.List;
    import org.springframework.http.HttpStatus;
    import org.springframework.http.ResponseEntity;
    import org.springframework.web.bind.annotation.DeleteMapping;
    import org.springframework.web.bind.annotation.GetMapping;
    import org.springframework.web.bind.annotation.PathVariable;
    import org.springframework.web.bind.annotation.PostMapping;
    import org.springframework.web.bind.annotation.RequestBody;
    import org.springframework.web.bind.annotation.RequestMapping;
    import org.springframework.web.bind.annotation.RestController;

    @RestController
    @RequestMapping("/api/events")
    public class EventController {

        private final EventService eventService;

        public EventController(EventService eventService) {
            this.eventService = eventService;
        }
    
        @PostMapping
        public ResponseEntity<EventResponse> createEvent(@Valid @RequestBody CreateEventRequest request) {
            EventResponse created = eventService.createEvent(request);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        }

        @GetMapping
        public List<EventResponse> getAllEvents() {
            return eventService.getAllEvents();
        }

        @GetMapping("/{id}")
        public EventResponse getEventById(@PathVariable Long id) {
            return eventService.getEventById(id);
        }

        @DeleteMapping("/{id}")
        public ResponseEntity<Void> deleteEvent(@PathVariable Long id) {
            eventService.deleteEvent(id);
            return ResponseEntity.noContent().build();
        }
    }
