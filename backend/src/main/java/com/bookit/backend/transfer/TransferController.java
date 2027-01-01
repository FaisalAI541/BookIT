package com.bookit.backend.transfer;

import com.bookit.backend.model.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/transfers")
class TransferController {
    record Invite(@NotNull @Positive Long bookingId, @NotBlank @Email @Size(max = 254) String email) {}
    private final TransferService service;

    TransferController(TransferService service) {
        this.service = service;
    }

    @GetMapping
    List<TransferService.Item> mine(@AuthenticationPrincipal User user) {
        return service.history(user.getId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Long invite(@Valid @RequestBody Invite request, @AuthenticationPrincipal User user) {
        return service.invite(request.bookingId(), user.getId(), request.email());
    }

    @PostMapping("/{id}/{action}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decide(@PathVariable Long id, @PathVariable TransferService.Action action, @AuthenticationPrincipal User user) {
        service.decide(id, user.getId(), action);
    }
}
