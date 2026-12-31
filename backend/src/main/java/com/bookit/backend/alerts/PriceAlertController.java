package com.bookit.backend.alerts;

import com.bookit.backend.model.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/price-alerts")
class PriceAlertController {
    record Target(@Positive long targetPaise) {}
    private final PriceAlertService service;

    PriceAlertController(PriceAlertService service) {
        this.service = service;
    }

    @GetMapping
    PriceAlertService.Dashboard mine(@AuthenticationPrincipal User user) {
        return service.mine(user.getId());
    }

    @PutMapping("/events/{eventId}")
    PriceAlertService.Item watch(@AuthenticationPrincipal User user, @PathVariable Long eventId,
                                 @Valid @RequestBody Target target) {
        return service.watch(user.getId(), eventId, target.targetPaise());
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal User user, @PathVariable Long id) {
        service.read(user.getId(), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal User user, @PathVariable Long id) {
        service.remove(user.getId(), id);
    }
}
