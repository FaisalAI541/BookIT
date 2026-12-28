package com.bookit.backend.discovery;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Component
class DiscoveryStore {
    record View(long userId, long eventId, long timestamp) {}
    private static final Logger log = LoggerFactory.getLogger(DiscoveryStore.class);
    private static final String TRENDS = "bookit:discovery:sales:7d";
    private static final long WINDOW = Duration.ofDays(7).toMillis();
    // Redis 7. Late Kafka deliveries cannot move an existing view backwards.
    private static final DefaultRedisScript<Long> RECORD = new DefaultRedisScript<>("""
        redis.call('ZADD', KEYS[1], 'GT', ARGV[1], ARGV[2])
        redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[3])
        redis.call('ZREMRANGEBYRANK', KEYS[1], 0, -11)
        return redis.call('PEXPIRE', KEYS[1], ARGV[4])
        """, Long.class);

    private final LinkedHashMap<Long, List<View>> local = new LinkedHashMap<>();
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final DiscoveryRepository repository;
    private final Clock clock;

    DiscoveryStore(Optional<StringRedisTemplate> redis, ObjectMapper mapper, DiscoveryRepository repository,
                   Clock clock, @Value("${app.redis.enabled:true}") boolean enabled) {
        this.redis = enabled ? redis.orElseThrow() : null;
        this.mapper = mapper;
        this.repository = repository;
        this.clock = clock;
    }

    Map<Long, Long> sales(LocalDateTime now) {
        if (redis != null) {
            try {
                String data = redis.opsForValue().get(TRENDS);
                if (data != null) return mapper.readValue(data, new TypeReference<Map<Long, Long>>() {});
            } catch (RuntimeException ex) {
                log.warn("Could not read cached ticket trends");
            }
        }
        var counts = repository.trending(now.minusDays(7), now).stream()
                .collect(Collectors.toMap(DiscoveryRepository.Sales::getEventId, DiscoveryRepository.Sales::getTickets));
        if (redis != null) {
            try {
                redis.opsForValue().set(TRENDS, mapper.writeValueAsString(counts), Duration.ofMinutes(2));
            } catch (RuntimeException ex) {
                log.warn("Could not cache ticket trends");
            }
        }
        return counts;
    }

    private String key(long userId) {
        return "bookit:discovery:views:" + userId;
    }

    void record(View view) {
        long now = clock.millis();
        if (view.timestamp() <= now - WINDOW || view.timestamp() > now + 60000) return;
        if (redis != null) {
            redis.execute(RECORD, List.of(key(view.userId())), String.valueOf(view.timestamp()),
                    String.valueOf(view.eventId()), String.valueOf(now - WINDOW), String.valueOf(WINDOW));
            return;
        }
        synchronized (local) {
            var history = local.computeIfAbsent(view.userId(), ignored -> new ArrayList<>());
            if (history.stream().anyMatch(v -> v.eventId() == view.eventId() && v.timestamp() >= view.timestamp())) return;
            history.removeIf(v -> v.eventId() == view.eventId() || v.timestamp() <= now - WINDOW);
            history.add(view);
            history.sort(Comparator.comparingLong(View::timestamp).reversed());
            if (history.size() > 10) history.removeLast();
            if (local.size() > 1000) local.pollFirstEntry();
        }
    }

    List<Long> recent(long userId) {
        long cutoff = clock.millis() - WINDOW;
        if (redis != null) {
            try {
                var ids = redis.opsForZSet().reverseRangeByScore(key(userId), cutoff + 1, Double.POSITIVE_INFINITY, 0, 10);
                return ids == null ? List.of() : ids.stream().map(Long::valueOf).toList();
            } catch (RuntimeException ex) {
                log.warn("Recent views unavailable");
                return List.of();
            }
        }
        synchronized (local) {
            return local.getOrDefault(userId, List.of()).stream().filter(v -> v.timestamp() > cutoff)
                    .map(View::eventId).toList();
        }
    }
}
