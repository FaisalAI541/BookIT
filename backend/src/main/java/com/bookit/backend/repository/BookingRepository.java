package com.bookit.backend.repository;

import com.bookit.backend.model.Booking;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    @Query("""
            SELECT b FROM Booking b
            JOIN FETCH b.event
            JOIN FETCH b.user
            WHERE b.user.id = :userId
            ORDER BY b.createdAt DESC, b.id DESC
            """)
    List<Booking> findByUserIdWithDetails(@Param("userId") Long userId);

    @Query("""
            SELECT b FROM Booking b
            JOIN FETCH b.event
            JOIN FETCH b.user
            WHERE b.id = :id
            """)
    Optional<Booking> findWithDetailsById(@Param("id") Long id);

    @Query("select n from Booking b join b.seatNumbers n where b.event.id = :eventId and b.status = com.bookit.backend.model.BookingStatus.CONFIRMED")
    List<Integer> bookedNumbers(@Param("eventId") Long eventId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Booking b WHERE b.id = :id")
    Optional<Booking> findByIdForUpdate(@Param("id") Long id);

    boolean existsByEventId(Long eventId);
}
