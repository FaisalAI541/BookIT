package com.bookit.backend.controller;

import com.bookit.backend.service.SeatMapService;
import org.springframework.web.bind.annotation.*;

@RestController
public class SeatMapController {
    private final SeatMapService seats;

    public SeatMapController(SeatMapService seats) { this.seats = seats; }

    @GetMapping("/api/events/{eventId}/seats")
    public SeatMapService.SeatMap getSeats(@PathVariable Long eventId) {
        return seats.read(eventId);
    }
}
