package com.bookit.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@Embeddable
public record DemandRule(
        @NotNull @Column(name = "pricing_enabled") Boolean enabled,
        @NotNull @Min(100) @Max(150) @Column(name = "price_over_30") Integer over30,
        @NotNull @Min(100) @Max(150) @Column(name = "price_over_60") Integer over60,
        @NotNull @Min(100) @Max(150) @Column(name = "price_over_80") Integer over80,
        @NotNull @Min(100) @Max(150) @Column(name = "price_over_95") Integer over95
) {
    public static final DemandRule FIXED = new DemandRule(false, 110, 125, 140, 150);

    public int percent(int capacity, int available) {
        if (!enabled || capacity <= 0) return 100;
        // Compare exact ratios so fractional occupancy never falls between bands.
        long sold = (capacity - (long) available) * 100;
        if (sold > 95L * capacity) return over95;
        if (sold > 80L * capacity) return over80;
        if (sold > 60L * capacity) return over60;
        if (sold > 30L * capacity) return over30;
        return 100;
    }
}
