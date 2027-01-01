package com.bookit.backend.payment;

import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.model.User;
import com.bookit.backend.repository.*;
import com.bookit.backend.service.BookingService;
import com.bookit.backend.service.SeatPricing;
import com.bookit.backend.transfer.TransferService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@Service
public class CheckoutService {
    private final Payments payments;
    private final EventRepository events;
    private final UserRepository users;
    private final BookingRepository tickets;
    private final BookingService bookings;
    private final SeatHoldStore holds;
    private final RazorpayGateway gateway;
    private final TransactionTemplate tx;
    private final TransferService transfers;
    private final Clock clock;

    CheckoutService(Payments payments, EventRepository events, UserRepository users, BookingRepository tickets,
                    BookingService bookings, SeatHoldStore holds, RazorpayGateway gateway,
                    TransactionTemplate tx, Clock clock, TransferService transfers) {
        this.payments = payments;
        this.events = events;
        this.users = users;
        this.tickets = tickets;
        this.bookings = bookings;
        this.holds = holds;
        this.gateway = gateway;
        this.tx = tx;
        this.clock = clock;
        this.transfers = transfers;
    }

    // All checkout amounts are integer paise. These are illustrative test prices.
    public record Summary(String holdId, Long eventId, List<Integer> numbers, Instant expiresAt, Instant createdAt,
                          String mode, String state, String coupon, String breakdown, long subtotal, long discount, long fee,
                          long tax, long total, String orderId, String paymentId, Long bookingId, boolean transferred, String key) {}

    private Summary view(Payment p) {
        String state = p.state;
        var ticket = p.bookingId == null ? null : tickets.findById(p.bookingId).orElseThrow();
        boolean transferred = ticket != null && !ticket.getUser().getId().equals(p.ownerId);
        if (ticket != null && ticket.getStatus() == BookingStatus.CANCELLED
                && !"REFUNDED".equals(state)) {
            state = p.total == 0 ? "CANCELLED" : "REFUND_REQUIRED";
        }
        if (p.paymentId == null && (!clock.instant().isBefore(p.expiresAt) || holds.getHold(p.holdId).isEmpty())) {
            state = "EXPIRED";
        }
        return new Summary(p.holdId, p.eventId, Arrays.stream(p.numbers.split(",")).map(Integer::valueOf).toList(),
                p.expiresAt, p.createdAt, p.mode, state, p.coupon, p.breakdown, p.subtotal, p.discount, p.fee, p.tax,
                p.total, p.orderId, p.paymentId, p.bookingId, transferred, "razorpay".equals(p.mode) ? gateway.key : null);
    }

    private Payment owned(Payment p, User user) {
        if (!p.ownerId.equals(user.getId())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return p;
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private Payment lock(String id) {
        return payments.findByHoldId(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    List<Summary> history(User user) {
        return payments.findByOwnerIdOrderByCreatedAtDesc(user.getId()).stream().map(this::view).toList();
    }

    Summary quote(String id, String coupon, User user) {
        return tx.execute(status -> {
            Payment p = payments.findByHoldId(id).orElse(null);
            if (p == null) {
                var hold = holds.getHold(id).orElseThrow(() -> conflict("Hold expired"));
                if (!hold.userId().equals(user.getId())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
                var event = events.findByIdForUpdate(hold.eventId()).orElseThrow();
                // Serialize first visits from multiple tabs on the event row.
                p = payments.findByHoldId(id).orElse(null);
                if (p == null) {
                    p = new Payment();
                    p.holdId = id;
                    p.ownerId = user.getId();
                    p.eventId = event.getId();
                    p.seats = hold.seats();
                    p.numbers = hold.seatNumbers().stream().map(String::valueOf).collect(Collectors.joining(","));
                    p.expiresAt = hold.expiresAt();
                    p.createdAt = clock.instant();
                    var pricing = hold.pricing() == null ? SeatPricing.original(event) : hold.pricing();
                    p.subtotal = pricing.subtotal(hold.seatNumbers());
                    p.breakdown = pricing.breakdown(hold.seatNumbers());
                    p.mode = p.subtotal == 0 ? "free" : gateway.mode;
                    p.state = "DRAFT";
                    p.coupon = "";
                }
            }
            owned(p, user);
            if (p.orderId != null) {
                if (coupon != null && !coupon.equals(p.coupon)) throw conflict("Order already priced");
                return view(p);
            }
            if (coupon != null) p.coupon = coupon.trim().toUpperCase(Locale.ROOT);
            if (!p.coupon.isEmpty() && !"BOOK10".equals(p.coupon)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid coupon");
            }
            p.discount = p.coupon.isEmpty() ? 0 : Math.min(10000L, (p.subtotal + 5) / 10);
            p.fee = p.subtotal == 0 ? 0 : 2000L * p.seats;
            p.tax = p.fee * 18 / 100;
            p.total = p.subtotal - p.discount + p.fee + p.tax;
            return view(payments.save(p));
        });
    }

    Summary start(String id, long expectedTotal, User user) {
        return tx.execute(status -> {
            Payment p = owned(lock(id), user);
            if (p.paymentId != null) return view(p);
            if (expectedTotal != p.total) throw conflict("Price changed. Refresh checkout.");
            if ("EXPIRED".equals(view(p).state())) throw conflict("Hold expired");
            if (p.orderId == null) {
                if (p.total == 0) p.orderId = "free_" + id;
                else {
                    if (!gateway.mode.equals(p.mode)) throw conflict("Payment mode changed");
                    p.orderId = gateway.order(p);
                }
                p.state = "PENDING";
            }
            return view(p);
        });
    }

    Summary simulate(String id, boolean success, User user) {
        return tx.execute(status -> {
            Payment p = owned(lock(id), user);
            if (p.orderId == null || !(p.total == 0 ||
                    ("demo".equals(gateway.mode) && "demo".equals(p.mode)))) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            }
            if (p.paymentId != null) return view(p);
            if ("EXPIRED".equals(view(p).state())) throw conflict("Hold expired");
            if (!success) {
                p.state = "FAILED";
                return view(p);
            }
            return settle(p, p.mode + "_" + id);
        });
    }

    private Summary settle(Payment p, String paymentId) {
        p.paymentId = paymentId;
        var event = events.findByIdForUpdate(p.eventId);
        if (event.isEmpty() || !event.get().getEventDate().isAfter(java.time.LocalDateTime.now())
                || holds.getHold(p.holdId).isEmpty() || !clock.instant().isBefore(p.expiresAt)) {
            p.state = "REFUND_REQUIRED";
        } else {
            var booking = bookings.createSettledBooking(new CreateBookingRequest(p.eventId, p.seats, p.holdId),
                    users.findById(p.ownerId).orElseThrow(), BigDecimal.valueOf(p.total, 2));
            p.bookingId = booking.id();
            p.state = "CONFIRMED";
        }
        return view(p);
    }

    Summary check(String id, User user, String paymentId, String signature) {
        Payment p = owned(payments.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND)), user);
        if (!"razorpay".equals(p.mode) || p.orderId == null) throw conflict("No gateway order");
        if (paymentId != null) gateway.verifyCallback(p.orderId, paymentId, signature);
        return reconcile(p, paymentId);
    }

    void webhook(String orderId) {
        payments.findByOrderId(orderId).filter(p -> "razorpay".equals(p.mode)).ifPresent(p -> reconcile(p, null));
    }

    void refundWebhook(String paymentId) {
        payments.findByPaymentId(paymentId).filter(p -> "razorpay".equals(p.mode))
                .ifPresent(p -> reconcile(p, null));
    }

    // Both callbacks and webhooks re-read the provider. Never trust a browser-reported amount or status.
    private Summary reconcile(Payment snapshot, String requestedId) {
        JsonNode attempts = gateway.payments(snapshot.orderId);
        return tx.execute(status -> {
            Payment p = lock(snapshot.holdId);
            boolean failed = false;
            for (var attempt : attempts) {
                String id = attempt.path("id").asString("");
                if (id.isBlank() || (requestedId != null && !requestedId.equals(id))
                        || !p.orderId.equals(attempt.path("order_id").asString(""))
                        || !"INR".equals(attempt.path("currency").asString(""))
                        || p.total != attempt.path("amount").asLong(-1)) continue;
                String result = attempt.path("status").asString("");
                if ("failed".equals(result)) failed = true;
                if (p.paymentId != null && !id.equals(p.paymentId)) continue;
                if ("refunded".equals(result) && attempt.path("amount_refunded").asLong(0) == p.total) {
                    if (p.bookingId != null) bookings.recordRefund(p.bookingId, users.findById(p.ownerId).orElseThrow());
                    p.paymentId = id;
                    p.state = "REFUNDED";
                    return view(p);
                }
                if (!"captured".equals(result) || !attempt.path("captured").asBoolean(false)) continue;
                if (attempt.path("amount_refunded").asLong(0) > 0) {
                    if (!"REFUNDED".equals(p.state)) {
                        p.paymentId = id;
                        if (p.bookingId != null) {
                            tickets.findByIdForUpdate(p.bookingId).orElseThrow();
                            transfers.invalidate(p.bookingId);
                        }
                        p.state = "PARTIAL_REFUND";
                    }
                    return view(p);
                }
                if (p.paymentId == null) return settle(p, id);
            }
            if (failed && p.paymentId == null) p.state = "FAILED";
            return view(p);
        });
    }
}
