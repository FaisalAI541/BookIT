package com.bookit.backend.payment;

import com.bookit.backend.model.Booking;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AnalyticsRepository extends Repository<Booking, Long> {
    interface Day {
        LocalDate getDate();
        long getConfirmed();
        long getCancelled();
        long getTickets();
        long getAdmitted();
        long getRevenuePaise();
    }

    @Query("""
        select cast(b.createdAt as LocalDate) as date,
            sum(case when b.status = CONFIRMED then 1 else 0 end) as confirmed,
            sum(case when b.status = CANCELLED then 1 else 0 end) as cancelled,
            sum(case when b.status = CONFIRMED then b.seats else 0 end) as tickets,
            sum(case when b.status = CONFIRMED and b.checkedInAt is not null then b.seats else 0 end) as admitted,
            sum(case when b.status = CONFIRMED and p.state = 'CONFIRMED' then p.total else 0 end) as revenuePaise
        from Booking b left join Payment p on p.bookingId = b.id
        where b.createdAt >= :start and b.createdAt < :end
        group by cast(b.createdAt as LocalDate) order by cast(b.createdAt as LocalDate)
        """)
    List<Day> daily(LocalDateTime start, LocalDateTime end);

    interface Show {
        long getEventId();
        String getTitle();
        String getVenue();
        LocalDateTime getEventDate();
        int getCapacity();
        long getSold();
        long getOccupied();
    }

    // Rank by sales in the reporting period. Occupancy includes earlier bookings too.
    @Query("""
        select e.id as eventId, e.title as title, e.venue as venue, e.eventDate as eventDate,
            e.totalSeats as capacity, sum(b.seats) as occupied,
            sum(case when b.createdAt >= :start and b.createdAt < :end then b.seats else 0 end) as sold
        from Booking b join b.event e where b.status = CONFIRMED
        group by e.id, e.title, e.venue, e.eventDate, e.totalSeats
        having max(case when b.createdAt >= :start and b.createdAt < :end then 1 else 0 end) = 1
        order by sold desc, e.id asc limit 10
        """)
    List<Show> leaders(LocalDateTime start, LocalDateTime end);

    interface Demand {
        long getEventId();
        String getTitle();
        String getVenue();
        LocalDateTime getEventDate();
        long getWaiting();
    }

    // An offered ticket has already left the queue, even before the next cleanup pass.
    @Query("""
        select e.id as eventId, e.title as title, e.venue as venue, e.eventDate as eventDate,
               count(w.id) as waiting
        from WaitlistEntry w join Event e on e.id = w.eventId
        where w.holdId is null and e.eventDate > :now
        group by e.id, e.title, e.venue, e.eventDate
        order by waiting desc, e.eventDate asc, e.id asc limit 10
        """)
    List<Demand> demand(LocalDateTime now);

    interface Outcome {
        String getState();
        com.bookit.backend.model.BookingStatus getBookingStatus();
        long getOrders();
    }

    @Query("""
        select p.state as state, b.status as bookingStatus, count(p) as orders
        from Payment p left join Booking b on b.id = p.bookingId
        where p.createdAt >= :start and p.createdAt < :end and p.total > 0
            and p.state in ('CONFIRMED','FAILED','REFUNDED','REFUND_REQUIRED','PARTIAL_REFUND')
        group by p.state, b.status
        """)
    List<Outcome> outcomes(Instant start, Instant end);
}
