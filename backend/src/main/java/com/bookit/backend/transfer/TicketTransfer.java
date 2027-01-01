package com.bookit.backend.transfer;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "ticket_transfers", indexes = {
    @Index(columnList = "booking_id,state"), @Index(columnList = "sender_id"),
    @Index(columnList = "recipient_id"), @Index(columnList = "state,expires_at"),
    @Index(columnList = "mail_due")
})
public class TicketTransfer {
    enum State { PENDING, ACCEPTED, DECLINED, WITHDRAWN, EXPIRED, INVALIDATED }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(name = "booking_id", nullable = false) Long bookingId;
    @Column(name = "sender_id", nullable = false) Long senderId;
    @Column(name = "recipient_id", nullable = false) Long recipientId;
    @Enumerated(EnumType.STRING) @Column(nullable = false) State state = State.PENDING;
    @Column(nullable = false) Instant createdAt;
    @Column(name = "expires_at", nullable = false) Instant expiresAt;
    Instant resolvedAt;
    @Column(name = "mail_due") Instant mailDue;
    int attempts;

    protected TicketTransfer() {}

    TicketTransfer(Long booking, Long sender, Long recipient, Instant now, Instant expiry) {
        bookingId = booking;
        senderId = sender;
        recipientId = recipient;
        createdAt = now;
        expiresAt = expiry;
    }
}
