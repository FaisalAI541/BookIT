package com.bookit.backend.waitlist;

import com.bookit.backend.model.User;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/waitlist")
class WaitlistController {
    private final WaitlistService service;

    WaitlistController(WaitlistService service) {
        this.service = service;
    }

    @GetMapping
    List<WaitlistService.Status> mine(@AuthenticationPrincipal User user) {
        return service.mine(user.getId());
    }

    @PostMapping("/{eventId}")
    WaitlistService.Status join(@PathVariable Long eventId, @AuthenticationPrincipal User user) {
        return service.join(eventId, user.getId());
    }

    @DeleteMapping("/{eventId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leave(@PathVariable Long eventId, @AuthenticationPrincipal User user) {
        service.leave(eventId, user.getId());
    }
}
