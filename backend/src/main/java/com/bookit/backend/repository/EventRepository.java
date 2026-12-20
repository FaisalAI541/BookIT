package com.bookit.backend.repository;

import com.bookit.backend.model.Event;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EventRepository extends JpaRepository<Event, Long> {

    // Acquire a row-level write lock (SELECT ... FOR UPDATE) to serialize concurrent seat updates.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM Event e WHERE e.id = :id")
    Optional<Event> findByIdForUpdate(@Param("id") Long id);

    boolean existsByTitle(String title);

    java.util.List<Event> findAllByTitle(String title);
}
