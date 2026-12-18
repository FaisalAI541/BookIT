package com.bookit.backend.cache;

import com.bookit.backend.config.RedisProperties;
import com.bookit.backend.dto.EventResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "false")
public class InMemoryEventCache implements EventCache {

    private final Map<Long, CacheEntry<EventResponse>> eventsById = new ConcurrentHashMap<>();
    private final RedisProperties redisProperties;
    private final Clock clock;
    private volatile CacheEntry<List<EventResponse>> allEventsEntry;

    public InMemoryEventCache(RedisProperties redisProperties, Clock clock) {
        this.redisProperties = redisProperties;
        this.clock = clock;
    }

    @Override
    public Optional<List<EventResponse>> getAllEvents() {
        CacheEntry<List<EventResponse>> entry = allEventsEntry;
        if (entry == null || entry.isExpired(clock.instant())) {
            allEventsEntry = null;
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }

    @Override
    public void putAllEvents(List<EventResponse> events) {
        Instant expiresAt = clock.instant().plus(redisProperties.getEventCacheTtl());
        allEventsEntry = new CacheEntry<>(List.copyOf(events), expiresAt);
    }

    @Override
    public Optional<EventResponse> getEvent(Long eventId) {
        CacheEntry<EventResponse> entry = eventsById.get(eventId);
        if (entry == null || entry.isExpired(clock.instant())) {
            eventsById.remove(eventId);
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }

    @Override
    public void putEvent(EventResponse event) {
        Instant expiresAt = clock.instant().plus(redisProperties.getEventCacheTtl());
        eventsById.put(event.id(), new CacheEntry<>(event, expiresAt));
    }

    @Override
    public void evictEvent(Long eventId) {
        eventsById.remove(eventId);
        allEventsEntry = null;
    }

    @Override
    public void evictAll() {
        eventsById.clear();
        allEventsEntry = null;
    }

    private record CacheEntry<T>(T value, Instant expiresAt) {
        boolean isExpired(Instant now) {
            return !expiresAt.isAfter(now);
        }
    }
}
