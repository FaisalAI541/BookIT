package com.bookit.backend.transfer;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface Transfers extends JpaRepository<TicketTransfer, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<TicketTransfer> findOneById(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<TicketTransfer> findByBookingIdAndState(Long bookingId, TicketTransfer.State state);

    @Query("select t.bookingId from TicketTransfer t where t.id = :id and (t.senderId = :user or t.recipientId = :user)")
    Optional<Long> bookingFor(Long id, Long user);

    @Query("""
        select t as transfer, b.event.title as title, b.event.eventDate as eventDate, b.seats as seats,
               s.name as sender, r.email as recipient
        from TicketTransfer t join Booking b on b.id = t.bookingId
        join User s on s.id = t.senderId join User r on r.id = t.recipientId
        where t.senderId = :user or t.recipientId = :user order by t.id desc
        """)
    List<Row> history(Long user);

    interface Row {
        TicketTransfer getTransfer();
        String getTitle();
        java.time.LocalDateTime getEventDate();
        int getSeats();
        String getSender();
        String getRecipient();
    }

    @Query("select t.id from TicketTransfer t where t.state = :state and t.expiresAt <= :now order by t.id limit 100")
    List<Long> expired(TicketTransfer.State state, Instant now);

    @Query("select t.id from TicketTransfer t where t.mailDue <= :now order by t.mailDue limit 25")
    List<Long> due(Instant now);
}
