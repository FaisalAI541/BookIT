package com.bookit.backend.pricing;

import com.bookit.backend.model.DemandRule;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/events/{id}/pricing")
class PricingController {
    private final PricingService pricing;

    PricingController(PricingService pricing) {
        this.pricing = pricing;
    }

    @GetMapping
    PricingService.Report get(@PathVariable Long id) {
        return pricing.get(id);
    }

    @PutMapping
    PricingService.Report configure(@PathVariable Long id, @Valid @RequestBody DemandRule rule) {
        return pricing.configure(id, rule);
    }
}
