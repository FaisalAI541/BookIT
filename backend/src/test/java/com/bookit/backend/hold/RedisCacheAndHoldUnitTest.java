package com.bookit.backend.hold;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.bookit.backend.cache.InMemoryEventCache;
import com.bookit.backend.cache.RedisEventCache;
import com.bookit.backend.config.RedisProperties;
import com.bookit.backend.dto.EventResponse;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import tools.jackson.databind.ObjectMapper;

class RedisCacheAndHoldUnitTest {

    @Test
    void inMemoryEventCacheExpiresEntriesByClock() {
        MutableClock clock = new MutableClock(Instant.parse("2027-01-01T10:00:00Z"));
        RedisProperties properties = new RedisProperties();
        properties.setEventCacheTtl(Duration.ofSeconds(30));
        InMemoryEventCache cache = new InMemoryEventCache(properties, clock);

        EventResponse event = sampleEvent(1L, 100);
        cache.putEvent(event);
        cache.putAllEvents(List.of(event));

        assertThat(cache.getEvent(1L)).contains(event);
        assertThat(cache.getAllEvents()).contains(List.of(event));

        clock.advance(Duration.ofSeconds(30));
        assertThat(cache.getEvent(1L)).isEmpty();
        assertThat(cache.getAllEvents()).isEmpty();
    }

    @Test
    void inMemorySeatHoldStoreExpiresHoldsAndFreesCapacity() {
        MutableClock clock = new MutableClock(Instant.parse("2027-01-01T10:00:00Z"));
        InMemorySeatHoldStore store = new InMemorySeatHoldStore(clock);
        Duration ttl = Duration.ofMinutes(2);

        SeatHoldRecord hold = new SeatHoldRecord("h-1", 42L, 1L, 4, clock.instant().plus(ttl));
        assertThat(store.tryCreateHold(hold, 5, ttl)).isTrue();
        assertThat(store.getActiveHeldSeats(42L)).isEqualTo(4);

        SeatHoldRecord tooMany = new SeatHoldRecord("h-2", 42L, 2L, 2, clock.instant().plus(ttl));
        assertThat(store.tryCreateHold(tooMany, 5, ttl)).isFalse();

        clock.advance(Duration.ofMinutes(2));
        assertThat(store.getHold("h-1")).isEmpty();
        assertThat(store.getActiveHeldSeats(42L)).isZero();
        assertThat(store.tryCreateHold(tooMany, 5, ttl)).isTrue();
    }

    @Test
    @SuppressWarnings("unchecked")
    void redisEventCacheSerializesAndFallsBackGracefullyOnErrors() {
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        ObjectMapper objectMapper = new ObjectMapper();
        RedisProperties properties = new RedisProperties();
        RedisEventCache cache = new RedisEventCache(redisTemplate, objectMapper, properties);

        EventResponse event = sampleEvent(7L, 50);
        String json = objectMapper.writeValueAsString(event);
        when(valueOps.get("bookit:events:7")).thenReturn(json);

        assertThat(cache.getEvent(7L)).contains(event);

        when(valueOps.get("bookit:events:7")).thenThrow(new RedisConnectionFailureException("down"));
        assertThat(cache.getEvent(7L)).isEmpty();
    }

    @Test
    void redisSeatHoldStoreSerializesRecordAndExecutesLuaScript() {
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ObjectMapper objectMapper = new ObjectMapper();
        MutableClock clock = new MutableClock(Instant.parse("2027-01-01T10:00:00Z"));
        RedisSeatHoldStore store = new RedisSeatHoldStore(redisTemplate, objectMapper, clock);

        when(redisTemplate.execute(any(), anyList(), anyString(), anyString(), anyString(),
                anyString(), anyString(), anyString(), anyString(), anyString()))
                .thenReturn(1L);

        SeatHoldRecord hold = new SeatHoldRecord(
                "hold-123", 1L, 2L, 3, clock.instant().plus(Duration.ofMinutes(5)));
        assertThat(store.tryCreateHold(hold, 10, Duration.ofMinutes(5))).isTrue();
    }

    private static EventResponse sampleEvent(Long id, int availableSeats) {
        return new EventResponse(
                id,
                "Spring Boot Live",
                "Workshop",
                "Bengaluru",
                LocalDateTime.of(2027, 2, 10, 18, 30),
                100,
                availableSeats,
                new BigDecimal("499.00"),
                "TECH",
                LocalDateTime.of(2026, 12, 18, 12, 0), null
        );
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant initial) {
            this.current = initial;
        }

        void advance(Duration duration) {
            this.current = this.current.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
