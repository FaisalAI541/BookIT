package com.bookit.backend.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import java.time.Instant;
import java.util.UUID;
import java.util.Set;
import java.util.HashSet;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "bookings")
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "event_id", nullable = false)
    private Event event;

    @Column(nullable = false)
    private Integer seats;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal totalPrice;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BookingStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime cancelledAt;

    @Column(unique = true)
    private UUID entryCode;
    private Long originalBuyerId;

    public Long getBuyerId() {
        return originalBuyerId == null ? user.getId() : originalBuyerId;
    }

    public void transferTo(User recipient) {
        if (status != BookingStatus.CONFIRMED || checkedInAt != null) {
            throw new IllegalStateException("Only unused confirmed tickets can transfer");
        }
        originalBuyerId = getBuyerId();
        user = recipient;
        entryCode = UUID.randomUUID();
    }

    private Instant checkedInAt;
    private Long checkedInBy;

    public Instant getCheckedInAt() {
        return checkedInAt;
    }

    // Existing bookings get a stable code on the first owner request under a row lock.
    public UUID issueEntryCode() {
        if (entryCode == null) entryCode = UUID.randomUUID();
        return entryCode;
    }

    public void checkIn(Instant time, Long staffId) {
        if (status != BookingStatus.CONFIRMED || checkedInAt != null) {
            throw new IllegalStateException("Ticket cannot be admitted");
        }
        checkedInAt = time;
        checkedInBy = staffId;
    }

    @ElementCollection
    @CollectionTable(name = "booking_seats", joinColumns = @JoinColumn(name = "booking_id"))
    @Column(name = "seat_number", nullable = false)
    private Set<Integer> seatNumbers = new HashSet<>();

    public Set<Integer> getSeatNumbers() {
        return seatNumbers;
    }

    protected Booking() {
    }

    public Booking(User user, Event event, Integer seats, BigDecimal totalPrice) {
        this.user = user;
        this.event = event;
        this.seats = seats;
        this.totalPrice = totalPrice;
        this.status = BookingStatus.CONFIRMED;
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        issueEntryCode();
    }

    public void cancel(LocalDateTime timestamp) {
        this.status = BookingStatus.CANCELLED;
        this.cancelledAt = timestamp;
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public Event getEvent() {
        return event;
    }

    public Integer getSeats() {
        return seats;
    }

    public BigDecimal getTotalPrice() {
        return totalPrice;
    }

    public BookingStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getCancelledAt() {
        return cancelledAt;
    }
}
