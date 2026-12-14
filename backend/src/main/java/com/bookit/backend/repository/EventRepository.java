package com.bookit.backend.repository;

    import com.bookit.backend.model.Event;
    import org.springframework.data.jpa.repository.JpaRepository;

    public interface EventRepository extends JpaRepository<Event, Long> {
}