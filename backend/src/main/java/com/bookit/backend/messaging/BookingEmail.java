package com.bookit.backend.messaging;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "booking_emails", indexes = @Index(name = "booking_emails_due", columnList = "due_at"),
        uniqueConstraints = @UniqueConstraint(columnNames = {"booking_id", "event_type"}))
class BookingEmail {
    enum State { PENDING, SENDING, RETRY, SENT, SKIPPED, DEAD }

    @Id String messageId;
    @Version Long version;
    @Column(name = "booking_id", nullable = false) Long bookingId;
    @Enumerated(EnumType.STRING) @Column(name = "event_type", nullable = false) BookingEventType eventType;
    @Enumerated(EnumType.STRING) @Column(nullable = false) State state;
    int attempts;
    Instant createdAt;
    @Column(name = "due_at") Instant dueAt;
    Instant sentAt;
    String lastError;

    protected BookingEmail() {}

    BookingEmail(BookingEventMessage message) {
        messageId = message.messageId();
        bookingId = message.bookingId();
        eventType = message.eventType();
        createdAt = message.occurredAt();
        dueAt = createdAt;
        state = State.PENDING;
    }
}
