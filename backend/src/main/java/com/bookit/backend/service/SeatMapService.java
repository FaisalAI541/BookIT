package com.bookit.backend.service;

import java.util.ArrayList;
import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.model.Event;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.repository.EventRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SeatMapService {
    public record SeatMap(int totalSeats, int availableThrough, Set<Integer> held, Set<Integer> booked, SeatPricing pricing) {}

    private final EventRepository events;
    private final BookingRepository bookings;
    private final SeatHoldStore holds;

    public SeatMapService(EventRepository events, BookingRepository bookings, SeatHoldStore holds) {
        this.events = events;
        this.bookings = bookings;
        this.holds = holds;
    }

    @Transactional(readOnly = true)
    public SeatMap read(Long eventId) {
        var event = events.findById(eventId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return snapshot(event, null);
    }

    // Called while the event write lock is held, immediately before reserving the seats.
    public void validate(Event event, int count, List<Integer> numbers, String ownHold) {
        if (numbers.isEmpty() || (ownHold == null && numbers.size() > 10) || numbers.size() != count ||
                new HashSet<>(numbers).size() != count ||
                numbers.stream().anyMatch(n -> n == null || n < 1 || n > event.getTotalSeats())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid seat selection");
        }
        var map = snapshot(event, ownHold);
        if (numbers.stream().anyMatch(n -> (ownHold == null && n > map.availableThrough()) || map.booked().contains(n) || map.held().contains(n))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Selected seats are no longer available");
        }
    }

    public List<Integer> assignAvailable(Event event, int count, String ownHold) {
        var map = snapshot(event, ownHold);
        var assigned = new ArrayList<Integer>();
        for (long seat = 1; seat <= map.availableThrough() && assigned.size() < count; seat++) {
            int number = (int) seat;
            if (!map.held().contains(number) && !map.booked().contains(number)) assigned.add(number);
        }
        if (assigned.size() != count) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Not enough available seats");
        }
        return assigned;
    }

    private SeatMap snapshot(Event event, String ownHold) {
        Set<Integer> booked = new TreeSet<>(bookings.bookedNumbers(event.getId()));
        Set<Integer> held = new TreeSet<>();
        int available = event.getAvailableSeats();
        for (var hold : holds.activeHolds(event.getId())) {
            if (hold.holdId().equals(ownHold)) continue;
            available -= hold.seats();
            if (hold.seatNumbers() != null) held.addAll(hold.seatNumbers());
        }
        // Existing count-only sales and seeded occupancy take the highest unassigned numbers.
        var assigned = new TreeSet<>(booked);
        assigned.addAll(held);
        int through = Math.max(0, available);
        for (int number : assigned) {
            if (number > through) break;
            through++;
        }
        return new SeatMap(event.getTotalSeats(), through, held, booked, SeatPricing.forEvent(event));
    }
}
