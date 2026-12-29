package com.bookit.backend.service;

import com.bookit.backend.model.Event;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/** Stable seat IDs match the eight-seat rows and interleaved sections in venue.ts. */
public record SeatPricing(String layout, List<Band> bands, long basePaise, int demandPercent, boolean dynamic) {
    public record Band(String tier, long paise, int first, int last, int stride) {
        boolean includes(int seat) {
            return seat >= first && seat <= last && (seat - first) % stride == 0;
        }
    }

    private static String layout(Event event) {
        String category = event.getCategory();
        String venue = event.getVenue().toLowerCase(Locale.ROOT);
        if ("SPORTS".equals(category)) return "stadium";
        if ("MOVIE".equals(category) || venue.matches(".*\\b(cinemas?|multiplex|imax|pvr|inox)\\b.*")) return "screen";
        if (venue.matches(".*\\b(stadium|arena|pavilion|amphitheatre|amphitheater)\\b.*")) return "concert";
        if (venue.matches(".*\\b(grounds?|park|lawns?|open air)\\b.*")) return "grounds";
        if (venue.matches(".*\\b(auditorium|hall|theatre|theater|vedika)\\b.*")) return "stage";
        return switch (category) {
            case "CONCERT" -> "concert";
            case "TECH" -> "admission";
            default -> "stage";
        };
    }

    public static SeatPricing forEvent(Event event) {
        return bandsFor(event, event.currentPricePaise(), event.demandPercent(), event.getDemandRule().enabled());
    }

    // Holds created before dynamic pricing used the original, fixed base.
    public static SeatPricing original(Event event) {
        return bandsFor(event, event.getPrice().movePointRight(2).longValueExact(), 100, false);
    }

    private static SeatPricing bandsFor(Event event, long base, int percent, boolean dynamic) {
        String layout = layout(event);
        int capacity = event.getTotalSeats();
        int rows = Math.ceilDiv(capacity, 8);
        if (base == 0 || layout.equals("admission") || capacity < 4 ||
                (rows < 3 && (layout.equals("screen") || layout.equals("stage")))) {
            return new SeatPricing(layout, List.of(new Band("Regular", base, 1, capacity, 1)), base, percent, dynamic);
        }
        long premium = scaled(base, 125);
        long vip = scaled(base, 150);
        if (layout.equals("screen") || layout.equals("stage")) {
            int edge = rows / 3 * 8;
            int middle = (rows - rows / 3) * 8;
            boolean cinema = layout.equals("screen");
            return new SeatPricing(layout, List.of(
                    new Band(cinema ? "Regular" : "VIP", cinema ? base : vip, 1, edge, 1),
                    new Band("Premium", premium, edge + 1, middle, 1),
                    new Band(cinema ? "VIP" : "Regular", cinema ? vip : base, middle + 1, capacity, 1)), base, percent, dynamic);
        }
        boolean stadium = layout.equals("stadium");
        return new SeatPricing(layout, List.of(
                new Band(stadium ? "Regular" : "VIP", stadium ? base : vip, 1, capacity, 4),
                new Band("Premium", premium, 2, capacity, 2),
                new Band(stadium ? "VIP" : "Regular", stadium ? vip : base, 3, capacity, 4)), base, percent, dynamic);
    }

    private static long scaled(long base, int percent) {
        return BigDecimal.valueOf(base).multiply(BigDecimal.valueOf(percent, 2))
                .setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    public long subtotal(List<Integer> seats) {
        long total = 0;
        for (int seat : seats) {
            Band band = bands.stream().filter(b -> b.includes(seat)).findFirst().orElseThrow();
            total = Math.addExact(total, band.paise());
        }
        return total;
    }

    public String breakdown(List<Integer> seats) {
        return bands.stream().map(b -> {
            long count = seats.stream().filter(b::includes).count();
            return count == 0 ? "" : count + " × " + b.tier() + " ₹" + BigDecimal.valueOf(b.paise(), 2);
        }).filter(line -> !line.isEmpty()).collect(Collectors.joining(" · "));
    }
}
