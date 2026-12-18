package com.bookit.backend.cache;

import com.bookit.backend.config.RedisProperties;
import com.bookit.backend.dto.EventResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "true", matchIfMissing = true)
public class RedisEventCache implements EventCache {

    private static final Logger log = LoggerFactory.getLogger(RedisEventCache.class);
    private static final String ALL_EVENTS_KEY = "bookit:events:all";
    private static final String EVENT_KEY_PREFIX = "bookit:events:";
    private static final TypeReference<List<EventResponse>> EVENT_LIST_TYPE = new TypeReference<>() {};

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final RedisProperties redisProperties;

    public RedisEventCache(
            StringRedisTemplate redisTemplate,
            ObjectMapper objectMapper,
            RedisProperties redisProperties) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.redisProperties = redisProperties;
    }

    @Override
    public Optional<List<EventResponse>> getAllEvents() {
        try {
            String json = redisTemplate.opsForValue().get(ALL_EVENTS_KEY);
            if (json == null) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, EVENT_LIST_TYPE));
        } catch (RuntimeException ex) {
            log.warn("Failed to read all events from Redis cache, falling back to DB: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void putAllEvents(List<EventResponse> events) {
        try {
            String json = objectMapper.writeValueAsString(events);
            redisTemplate.opsForValue().set(ALL_EVENTS_KEY, json, redisProperties.getEventCacheTtl());
        } catch (RuntimeException ex) {
            log.warn("Failed to write all events to Redis cache: {}", ex.getMessage());
        }
    }

    @Override
    public Optional<EventResponse> getEvent(Long eventId) {
        try {
            String json = redisTemplate.opsForValue().get(eventKey(eventId));
            if (json == null) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, EventResponse.class));
        } catch (RuntimeException ex) {
            log.warn("Failed to read event {} from Redis cache, falling back to DB: {}", eventId, ex.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void putEvent(EventResponse event) {
        try {
            String json = objectMapper.writeValueAsString(event);
            redisTemplate.opsForValue().set(eventKey(event.id()), json, redisProperties.getEventCacheTtl());
        } catch (RuntimeException ex) {
            log.warn("Failed to write event {} to Redis cache: {}", event.id(), ex.getMessage());
        }
    }

    @Override
    public void evictEvent(Long eventId) {
        try {
            redisTemplate.delete(List.of(eventKey(eventId), ALL_EVENTS_KEY));
        } catch (RuntimeException ex) {
            log.warn("Failed to evict event {} from Redis cache: {}", eventId, ex.getMessage());
        }
    }

    @Override
    public void evictAll() {
        try {
            List<String> keysToDelete = redisTemplate.execute((RedisCallback<List<String>>) connection -> {
                List<String> found = new ArrayList<>();
                ScanOptions options = ScanOptions.scanOptions()
                        .match(EVENT_KEY_PREFIX + "*")
                        .count(100)
                        .build();
                try (Cursor<byte[]> cursor = connection.keyCommands().scan(options)) {
                    while (cursor.hasNext()) {
                        found.add(new String(cursor.next(), StandardCharsets.UTF_8));
                    }
                }
                return found;
            });
            if (keysToDelete != null && !keysToDelete.isEmpty()) {
                redisTemplate.delete(keysToDelete);
            }
        } catch (RuntimeException ex) {
            log.warn("Failed to evict all events from Redis cache: {}", ex.getMessage());
        }
    }

    private static String eventKey(Long eventId) {
        return EVENT_KEY_PREFIX + eventId;
    }
}
