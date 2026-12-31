package com.bookit.backend.alerts;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "price_alerts", indexes = {
        @Index(name = "alert_threshold", columnList = "event_id,watching,target_paise"),
        @Index(name = "alert_mail", columnList = "mail_due")
}, uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "event_id", "watching"}))
public class PriceAlert {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(name = "user_id", nullable = false) Long userId;
    @Column(name = "event_id", nullable = false) Long eventId;
    @Column(name = "target_paise", nullable = false) long targetPaise;
    // NULL allows multiple completed alerts while TRUE is unique per user and show.
    Boolean watching = true;
    Long matchedPaise;
    Instant matchedAt;
    boolean seen;
    @Column(name = "mail_due") Instant mailDue;
    int attempts;

    protected PriceAlert() {}

    PriceAlert(Long userId, Long eventId, long targetPaise) {
        this.userId = userId;
        this.eventId = eventId;
        this.targetPaise = targetPaise;
    }
}
