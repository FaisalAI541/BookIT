package com.bookit.backend.payment;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "checkout_payments")
class Payment {
    @Id String holdId;
    Long ownerId;
    Long eventId;
    int seats;
    String numbers;
    Instant expiresAt;
    Instant createdAt;
    String mode;
    String state;
    String coupon;
    String breakdown;
    long subtotal;
    long discount;
    long fee;
    long tax;
    long total;
    @Column(unique = true) String orderId;
    @Column(unique = true) String paymentId;
    @Column(unique = true) Long bookingId;

    protected Payment() {}
}
