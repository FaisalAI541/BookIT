package com.bookit.backend.waitlist;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "waitlist_entries",
        uniqueConstraints = @UniqueConstraint(columnNames = {"event_id", "user_id"}),
        indexes = {
                @Index(name = "waitlist_fifo", columnList = "event_id,id"),
                @Index(name = "waitlist_member", columnList = "user_id"),
                @Index(name = "waitlist_mail", columnList = "notify_at")
        })
class WaitlistEntry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(name = "event_id", nullable = false) Long eventId;
    @Column(name = "user_id", nullable = false) Long userId;
    @Column(unique = true) String holdId;
    Instant expiresAt;
    @Column(name = "notify_at") Instant notifyAt;
    int attempts;

    protected WaitlistEntry() {}

    WaitlistEntry(Long eventId, Long userId) {
        this.eventId = eventId;
        this.userId = userId;
    }
}
