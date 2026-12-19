package com.bookit.backend.hold;

import java.util.List;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "false")
public class InMemorySeatHoldStore implements SeatHoldStore {

    private final Map<String, SeatHoldRecord> holdsById = new HashMap<>();
    private final Clock clock;

    public InMemorySeatHoldStore(Clock clock) {
        this.clock = clock;
    }

    @Override
    public synchronized boolean tryCreateHold(SeatHoldRecord hold, int dbAvailableSeats, Duration ttl) {
        pruneExpired(clock.instant());
        int held = sumHeldSeats(hold.eventId());
        if (held + hold.seats() > dbAvailableSeats) {
            return false;
        }
        holdsById.put(hold.holdId(), hold);
        return true;
    }

    @Override
    public synchronized Optional<SeatHoldRecord> getHold(String holdId) {
        pruneExpired(clock.instant());
        return Optional.ofNullable(holdsById.get(holdId));
    }

    @Override
    public synchronized boolean releaseHold(String holdId, Long eventId) {
        pruneExpired(clock.instant());
        SeatHoldRecord removed = holdsById.remove(holdId);
        return removed != null;
    }

    @Override
    public synchronized int getActiveHeldSeats(Long eventId) {
        pruneExpired(clock.instant());
        return sumHeldSeats(eventId);
    }

    @Override
    public synchronized void restoreHold(SeatHoldRecord hold) {
        if (!hold.isExpired(clock.instant())) {
            holdsById.put(hold.holdId(), hold);
        }
    }

    @Override
    public synchronized List<SeatHoldRecord> activeHolds(Long eventId) {
        pruneExpired(clock.instant());
        return holdsById.values().stream().filter(h -> h.eventId().equals(eventId)).toList();
    }

    public synchronized void clear() {
        holdsById.clear();
    }

    private void pruneExpired(Instant now) {
        Iterator<Map.Entry<String, SeatHoldRecord>> iterator = holdsById.entrySet().iterator();
        while (iterator.hasNext()) {
            if (iterator.next().getValue().isExpired(now)) {
                iterator.remove();
            }
        }
    }

    private int sumHeldSeats(Long eventId) {
        int total = 0;
        for (SeatHoldRecord record : holdsById.values()) {
            if (record.eventId().equals(eventId)) {
                total += record.seats();
            }
        }
        return total;
    }
}
