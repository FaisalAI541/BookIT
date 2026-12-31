package com.bookit.backend.alerts;

import com.bookit.backend.model.Event;
import jakarta.persistence.LockModeType;
import java.time.LocalDateTime;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface PriceAlerts extends JpaRepository<PriceAlert, Long> {
    Optional<PriceAlert> findByUserIdAndEventIdAndWatchingTrue(Long userId, Long eventId);

    interface DashboardRow {
        PriceAlert getAlert();
        Event getShow();
    }

    @Query("""
        select a as alert, e as show from PriceAlert a join Event e on e.id = a.eventId
        where a.userId = :userId and (a.matchedAt is not null or e.eventDate > :now)
        order by a.matchedAt desc nulls last, a.id desc
        """)
    List<DashboardRow> dashboard(Long userId, LocalDateTime now);

    @Modifying
    @Query("""
        update PriceAlert a set a.watching = null, a.matchedPaise = :price,
            a.matchedAt = :now, a.mailDue = :due
        where a.eventId = :eventId and a.watching = true and a.targetPaise >= :price
        """)
    int match(Long eventId, long price, Instant now, Instant due);

    @Modifying
    @Query("update PriceAlert a set a.seen = true where a.userId = :owner and a.id = :id and a.matchedAt is not null")
    int markRead(Long owner, Long id);

    @Modifying
    @Query("delete from PriceAlert a where a.userId = :owner and a.id = :id")
    int remove(Long owner, Long id);

    @Query("select a.id from PriceAlert a where a.mailDue <= :now order by a.mailDue, a.id limit 25")
    List<Long> due(Instant now);

    @Query("select a.id from PriceAlert a where a.eventId = :eventId and a.mailDue <= :now order by a.id limit 25")
    List<Long> dueForEvent(Long eventId, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PriceAlert> findOneById(Long id);
}
