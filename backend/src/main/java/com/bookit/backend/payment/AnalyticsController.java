package com.bookit.backend.payment;

import com.bookit.backend.model.BookingStatus;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class AnalyticsController {
    private final AnalyticsRepository reports;
    private final Clock clock;

    AnalyticsController(AnalyticsRepository reports, Clock clock) {
        this.reports = reports;
        this.clock = clock;
    }

    record Report(LocalDate from, LocalDate to, String zone, List<AnalyticsRepository.Day> daily,
                  List<AnalyticsRepository.Show> shows, Map<String, Long> payments) {}

    @GetMapping("/api/admin/analytics/waitlist")
    @Transactional(readOnly = true)
    public List<AnalyticsRepository.Demand> demand() {
        return reports.demand(LocalDateTime.ofInstant(clock.instant(), ZoneId.systemDefault()));
    }

    @GetMapping("/api/admin/analytics")
    @Transactional(readOnly = true)
    public Report analytics(@RequestParam(required = false) LocalDate from,
                            @RequestParam(required = false) LocalDate to,
                            @RequestParam(defaultValue = "30") int days) {
        // Booking timestamps are server-local. Payment timestamps are stored as instants.
        ZoneId zone = ZoneId.systemDefault();
        if ((from == null) != (to == null) || days < 1 || days > 366) throw invalidRange();
        if (from == null) {
            to = LocalDate.now(clock.withZone(zone));
            from = to.minusDays(days - 1L);
        }
        if (from.isAfter(to) || ChronoUnit.DAYS.between(from, to) >= 366 || to.getYear() > 9999
                || from.getYear() < 1) throw invalidRange();

        var start = from.atStartOfDay();
        var end = to.plusDays(1).atStartOfDay();
        var first = start.atZone(zone).toInstant();
        var last = end.atZone(zone).toInstant();
        var payments = new HashMap<String, Long>();
        for (var outcome : reports.outcomes(first, last)) {
            String state = outcome.getState();
            if ("CONFIRMED".equals(state) && outcome.getBookingStatus() != BookingStatus.CONFIRMED) {
                state = "REFUND_REQUIRED";
            }
            payments.merge(state, outcome.getOrders(), Long::sum);
        }
        payments.putIfAbsent("REFUND_REQUIRED", 0L);
        return new Report(from, to, zone.getId(), reports.daily(start, end), reports.leaders(start, end), payments);
    }

    private ResponseStatusException invalidRange() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select 1 to 366 consecutive days");
    }
}
