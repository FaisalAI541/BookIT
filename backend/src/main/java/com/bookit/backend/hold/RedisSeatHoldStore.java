package com.bookit.backend.hold;

import java.util.Objects;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "true", matchIfMissing = true)
public class RedisSeatHoldStore implements SeatHoldStore {

    private static final Logger log = LoggerFactory.getLogger(RedisSeatHoldStore.class);
    private static final String HOLD_KEY_PREFIX = "bookit:hold:";
    private static final String EVENT_HOLDS_ZSET_PREFIX = "bookit:event:holds:";
    private static final String EVENT_HOLD_SEATS_HASH_PREFIX = "bookit:event:hold-seats:";
    private static final long INDEX_TTL_BUFFER_MS = Duration.ofMinutes(1).toMillis();

    private static final DefaultRedisScript<Long> CREATE_HOLD_SCRIPT = new DefaultRedisScript<>(
            """
            local expired = redis.call('ZRANGEBYSCORE', KEYS[2], '-inf', ARGV[1])
            for i = 1, #expired do
              redis.call('HDEL', KEYS[3], expired[i])
              redis.call('ZREM', KEYS[2], expired[i])
            end
            local held = 0
            local vals = redis.call('HVALS', KEYS[3])
            for i = 1, #vals do
              held = held + tonumber(vals[i])
            end
            if held + tonumber(ARGV[3]) > tonumber(ARGV[2]) then
              return 0
            end
            redis.call('SET', KEYS[1], ARGV[5], 'PX', ARGV[6])
            redis.call('ZADD', KEYS[2], ARGV[7], ARGV[4])
            redis.call('HSET', KEYS[3], ARGV[4], ARGV[3])
            local targetTtl = tonumber(ARGV[8])
            if redis.call('PTTL', KEYS[2]) < targetTtl then
              redis.call('PEXPIRE', KEYS[2], targetTtl)
            end
            if redis.call('PTTL', KEYS[3]) < targetTtl then
              redis.call('PEXPIRE', KEYS[3], targetTtl)
            end
            return 1
            """,
            Long.class
    );

    private static final DefaultRedisScript<Long> RELEASE_HOLD_SCRIPT = new DefaultRedisScript<>(
            """
            local deleted = redis.call('DEL', KEYS[1])
            redis.call('ZREM', KEYS[2], ARGV[1])
            redis.call('HDEL', KEYS[3], ARGV[1])
            return deleted
            """,
            Long.class
    );

    private static final DefaultRedisScript<Long> ACTIVE_HELD_SEATS_SCRIPT = new DefaultRedisScript<>(
            """
            local expired = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
            for i = 1, #expired do
              redis.call('HDEL', KEYS[2], expired[i])
              redis.call('ZREM', KEYS[1], expired[i])
            end
            local held = 0
            local vals = redis.call('HVALS', KEYS[2])
            for i = 1, #vals do
              held = held + tonumber(vals[i])
            end
            return held
            """,
            Long.class
    );

    private static final DefaultRedisScript<Long> RESTORE_HOLD_SCRIPT = new DefaultRedisScript<>(
            """
            redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
            redis.call('ZADD', KEYS[2], ARGV[4], ARGV[1])
            redis.call('HSET', KEYS[3], ARGV[1], ARGV[5])
            local targetTtl = tonumber(ARGV[6])
            if redis.call('PTTL', KEYS[2]) < targetTtl then
              redis.call('PEXPIRE', KEYS[2], targetTtl)
            end
            if redis.call('PTTL', KEYS[3]) < targetTtl then
              redis.call('PEXPIRE', KEYS[3], targetTtl)
            end
            return 1
            """,
            Long.class
    );

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public RedisSeatHoldStore(
            StringRedisTemplate redisTemplate,
            ObjectMapper objectMapper,
            Clock clock) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    public boolean tryCreateHold(SeatHoldRecord hold, int dbAvailableSeats, Duration ttl) {
        try {
            long ttlMs = Math.max(1L, ttl.toMillis());
            long nowMs = clock.instant().toEpochMilli();
            long expireAtMs = hold.expiresAt().toEpochMilli();
            String holdJson = objectMapper.writeValueAsString(hold);

            Long result = redisTemplate.execute(
                    CREATE_HOLD_SCRIPT,
                    List.of(holdKey(hold.holdId()), zsetKey(hold.eventId()), hashKey(hold.eventId())),
                    String.valueOf(nowMs),
                    String.valueOf(dbAvailableSeats),
                    String.valueOf(hold.seats()),
                    hold.holdId(),
                    holdJson,
                    String.valueOf(ttlMs),
                    String.valueOf(expireAtMs),
                    String.valueOf(ttlMs + INDEX_TTL_BUFFER_MS)
            );
            return Long.valueOf(1L).equals(result);
        } catch (DataAccessException ex) {
            throw serviceUnavailable("create seat hold", ex);
        }
    }

    @Override
    public Optional<SeatHoldRecord> getHold(String holdId) {
        try {
            String json = redisTemplate.opsForValue().get(holdKey(holdId));
            if (json == null) {
                return Optional.empty();
            }
            SeatHoldRecord record = objectMapper.readValue(json, SeatHoldRecord.class);
            if (record.isExpired(clock.instant())) {
                releaseHold(holdId, record.eventId());
                return Optional.empty();
            }
            return Optional.of(record);
        } catch (DataAccessException ex) {
            throw serviceUnavailable("read seat hold", ex);
        }
    }

    @Override
    public boolean releaseHold(String holdId, Long eventId) {
        try {
            Long deleted = redisTemplate.execute(
                    RELEASE_HOLD_SCRIPT,
                    List.of(holdKey(holdId), zsetKey(eventId), hashKey(eventId)),
                    holdId
            );
            return deleted != null && deleted > 0;
        } catch (DataAccessException ex) {
            throw serviceUnavailable("release seat hold", ex);
        }
    }

    @Override
    public int getActiveHeldSeats(Long eventId) {
        try {
            long nowMs = clock.instant().toEpochMilli();
            Long held = redisTemplate.execute(
                    ACTIVE_HELD_SEATS_SCRIPT,
                    List.of(zsetKey(eventId), hashKey(eventId)),
                    String.valueOf(nowMs)
            );
            return held == null ? 0 : Math.toIntExact(held);
        } catch (DataAccessException ex) {
            throw serviceUnavailable("check held seats", ex);
        }
    }

    @Override
    public void restoreHold(SeatHoldRecord hold) {
        try {
            Instant now = clock.instant();
            long remainingMs = Duration.between(now, hold.expiresAt()).toMillis();
            if (remainingMs <= 0) {
                return;
            }
            String holdJson = objectMapper.writeValueAsString(hold);
            redisTemplate.execute(
                    RESTORE_HOLD_SCRIPT,
                    List.of(holdKey(hold.holdId()), zsetKey(hold.eventId()), hashKey(hold.eventId())),
                    hold.holdId(),
                    holdJson,
                    String.valueOf(remainingMs),
                    String.valueOf(hold.expiresAt().toEpochMilli()),
                    String.valueOf(hold.seats()),
                    String.valueOf(remainingMs + INDEX_TTL_BUFFER_MS)
            );
        } catch (RuntimeException ex) {
            log.warn("Failed to restore seat hold {} after rollback: {}", hold.holdId(), ex.getMessage());
        }
    }

    @Override
    public List<SeatHoldRecord> activeHolds(Long eventId) {
        try {
            Instant now = clock.instant();
            var ids = redisTemplate.opsForZSet().rangeByScore(zsetKey(eventId), now.toEpochMilli() + 1, Double.POSITIVE_INFINITY);
            if (ids == null || ids.isEmpty()) return List.of();
            var values = redisTemplate.opsForValue().multiGet(ids.stream().map(RedisSeatHoldStore::holdKey).toList());
            return values.stream().filter(Objects::nonNull)
                    .map(json -> objectMapper.readValue(json, SeatHoldRecord.class))
                    .filter(h -> !h.isExpired(now)).toList();
        } catch (DataAccessException ex) {
            throw serviceUnavailable("read seat map", ex);
        }
    }

    private static String holdKey(String holdId) {
        return HOLD_KEY_PREFIX + holdId;
    }

    private static String zsetKey(Long eventId) {
        return EVENT_HOLDS_ZSET_PREFIX + eventId;
    }

    private static String hashKey(Long eventId) {
        return EVENT_HOLD_SEATS_HASH_PREFIX + eventId;
    }

    private static ResponseStatusException serviceUnavailable(String operation, DataAccessException ex) {
        log.error("Redis unavailable while attempting to {}: {}", operation, ex.getMessage());
        return new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE, "Seat hold service is temporarily unavailable");
    }
}
