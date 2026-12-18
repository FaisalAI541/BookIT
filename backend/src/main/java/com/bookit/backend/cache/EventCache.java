package com.bookit.backend.cache;

import com.bookit.backend.dto.EventResponse;
import java.util.List;
import java.util.Optional;

public interface EventCache {

    Optional<List<EventResponse>> getAllEvents();

    void putAllEvents(List<EventResponse> events);

    Optional<EventResponse> getEvent(Long eventId);

    void putEvent(EventResponse event);

    void evictEvent(Long eventId);

    void evictAll();
}
