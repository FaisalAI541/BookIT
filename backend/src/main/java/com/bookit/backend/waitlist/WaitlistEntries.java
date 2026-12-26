package com.bookit.backend.waitlist;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

public interface WaitlistEntries extends JpaRepository<WaitlistEntry, Long> {
    boolean existsByEventIdAndHoldIdIsNull(Long eventId);
    Optional<WaitlistEntry> findByEventIdAndUserId(Long eventId, Long userId);
    List<WaitlistEntry> findTop25ByEventIdAndHoldIdIsNullOrderById(Long eventId);
    List<WaitlistEntry> findByEventIdAndHoldIdIsNotNull(Long eventId);

    @Modifying
    @Query("delete from WaitlistEntry w where w.eventId = :eventId")
    void clearEvent(Long eventId);

    List<WaitlistEntry> findByUserIdOrderById(Long userId);
    long countByEventIdAndHoldIdIsNullAndIdLessThan(Long eventId, Long id);

    @Query("select distinct w.eventId from WaitlistEntry w")
    List<Long> activeEvents();

    @Query("select w.id from WaitlistEntry w where w.notifyAt <= :now order by w.notifyAt limit 25")
    List<Long> due(Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<WaitlistEntry> findOneById(Long id);
}
