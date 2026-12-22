package com.bookit.backend.hold;

import java.util.List;
import java.time.Duration;
import java.util.Optional;

public interface SeatHoldStore {

    boolean tryCreateHold(SeatHoldRecord hold, int dbAvailableSeats, Duration ttl);

    Optional<SeatHoldRecord> getHold(String holdId);

    boolean releaseHold(String holdId, Long eventId);

    int getActiveHeldSeats(Long eventId);

    List<SeatHoldRecord> activeHolds(Long eventId);

    void restoreHold(SeatHoldRecord hold);
}
