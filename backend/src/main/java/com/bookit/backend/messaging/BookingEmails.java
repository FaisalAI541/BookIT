package com.bookit.backend.messaging;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface BookingEmails extends JpaRepository<BookingEmail, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<BookingEmail> findByMessageId(String messageId);

    @Query("select e.messageId from BookingEmail e where e.dueAt <= :now order by e.dueAt limit 25")
    List<String> due(Instant now);

    interface Receipt {
        String getBreakdown();
        long getSubtotal();
        long getDiscount();
        long getFee();
        long getTax();
        long getTotal();
        String getPaymentId();
    }

    @Query("""
        select p.breakdown as breakdown, p.subtotal as subtotal, p.discount as discount,
               p.fee as fee, p.tax as tax, p.total as total, p.paymentId as paymentId
        from Payment p where p.bookingId = :bookingId
        """)
    Optional<Receipt> receipt(Long bookingId);
}
