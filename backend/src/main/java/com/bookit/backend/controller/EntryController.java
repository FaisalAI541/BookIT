package com.bookit.backend.controller;

import com.bookit.backend.model.User;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.service.EntryService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class EntryController {
    private final EntryService entry;
    private final BookingRepository bookings;

    public EntryController(EntryService entry, BookingRepository bookings) {
        this.entry = entry;
        this.bookings = bookings;
    }

    @PostMapping("/api/bookings/{id}/pass")
    public EntryService.Pass pass(@PathVariable Long id, @AuthenticationPrincipal User user) {
        return entry.issue(id, user);
    }

    record Scan(@NotNull @Positive Long eventId, @NotNull UUID code) {}

    @PostMapping("/api/entry/scan")
    public EntryService.Result scan(@RequestBody @Valid Scan scan, @AuthenticationPrincipal User user) {
        return entry.scan(scan.eventId(), scan.code(), user);
    }

    @GetMapping("/api/entry/attendance")
    public List<BookingRepository.Attendance> attendance() {
        return bookings.attendance();
    }
}
