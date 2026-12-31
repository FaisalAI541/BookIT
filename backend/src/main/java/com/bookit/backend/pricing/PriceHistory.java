package com.bookit.backend.pricing;

import jakarta.persistence.*;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

@Entity
@Table(name = "price_history", indexes = @Index(name = "price_history_event", columnList = "event_id,id"))
class PriceHistory {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Embedded PriceChange change;

    protected PriceHistory() {}

    PriceHistory(PriceChange change) {
        this.change = change;
    }
}

interface PriceHistoryRepository extends Repository<PriceHistory, Long> {
    PriceHistory save(PriceHistory row);

    @Query("select p.change from PriceHistory p where p.change.eventId = :id order by p.id desc limit 50")
    List<PriceChange> latest(Long id);

    @Query("""
        select p.change from PriceHistory p where p.change.eventId = :id
        and p.change.previousPaise <> p.change.currentPaise order by p.id desc limit 50
        """)
    List<PriceChange> latestMovements(Long id);
}
