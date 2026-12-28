package com.bookit.backend.discovery;

import com.bookit.backend.model.Booking;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface DiscoveryRepository extends Repository<Booking, Long> {
    interface Sales {
        Long getEventId();
        long getTickets();
    }

    @Query("""
        select b.event.id as eventId, sum(b.seats) as tickets
        from Booking b where b.status = CONFIRMED and b.createdAt >= :since
        and b.event.eventDate > :now group by b.event.id
        """)
    List<Sales> trending(LocalDateTime since, LocalDateTime now);

    @Query("""
        select b.event.id from Booking b where b.user.id = :userId and b.status = CONFIRMED
        group by b.event.id order by max(b.createdAt) desc, b.event.id desc
        """)
    List<Long> booked(Long userId);
}
