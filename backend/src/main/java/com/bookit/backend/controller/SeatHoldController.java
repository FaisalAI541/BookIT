package com.bookit.backend.controller;

import com.bookit.backend.dto.CreateSeatHoldRequest;
import com.bookit.backend.dto.SeatHoldResponse;
import com.bookit.backend.model.User;
import com.bookit.backend.service.SeatHoldService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/holds")
public class SeatHoldController {

    private final SeatHoldService seatHoldService;

    public SeatHoldController(SeatHoldService seatHoldService) {
        this.seatHoldService = seatHoldService;
    }

    @PostMapping
    public ResponseEntity<SeatHoldResponse> createHold(
            @Valid @RequestBody CreateSeatHoldRequest request,
            @AuthenticationPrincipal User currentUser) {
        SeatHoldResponse created = seatHoldService.createHold(request, requireUser(currentUser));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{holdId}")
    public SeatHoldResponse getHold(
            @PathVariable String holdId,
            @AuthenticationPrincipal User currentUser) {
        return seatHoldService.getHold(holdId, requireUser(currentUser));
    }

    @DeleteMapping("/{holdId}")
    public ResponseEntity<Void> releaseHold(
            @PathVariable String holdId,
            @AuthenticationPrincipal User currentUser) {
        seatHoldService.releaseHold(holdId, requireUser(currentUser));
        return ResponseEntity.noContent().build();
    }

    private static User requireUser(User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return currentUser;
    }
}
