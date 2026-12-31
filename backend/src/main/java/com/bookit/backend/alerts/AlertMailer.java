package com.bookit.backend.alerts;

import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "true")
class AlertMailer {
    private static final Logger log = LoggerFactory.getLogger(AlertMailer.class);
    private final PriceAlerts alerts;
    private final UserRepository users;
    private final EventRepository events;
    private final JavaMailSender smtp;
    private final Optional<StringRedisTemplate> redis;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final String from;
    private final String webUrl;

    AlertMailer(PriceAlerts alerts, UserRepository users, EventRepository events, JavaMailSender smtp,
                Optional<StringRedisTemplate> redis, TransactionTemplate tx, Clock clock,
                @Value("${app.mail.from:bookings@bookit.test}") String from,
                @Value("${app.web-url:http://localhost:3000}") String webUrl) {
        this.alerts = alerts;
        this.users = users;
        this.events = events;
        this.smtp = smtp;
        this.redis = redis;
        this.tx = tx;
        this.clock = clock;
        this.from = from;
        this.webUrl = webUrl;
    }

    @Scheduled(scheduler = "mailScheduler", fixedDelayString = "${app.mail.poll-ms:5000}",
            initialDelayString = "${app.mail.poll-ms:5000}")
    void drain() {
        deliver(alerts.due(clock.instant()));
    }

    void wake(Long eventId) {
        deliver(alerts.dueForEvent(eventId, clock.instant()));
    }

    private void deliver(List<Long> ids) {
        for (Long id : ids) {
            try {
                var alert = tx.execute(status -> {
                    var row = alerts.findOneById(id).orElse(null);
                    var now = clock.instant();
                    if (row == null || row.mailDue == null || row.mailDue.isAfter(now)) return null;
                    row.mailDue = ++row.attempts < 4 ? now.plusSeconds(120) : null;
                    return row;
                });
                if (alert == null) continue;
                String key = "bookit:alert:sent:" + alert.id + ":" + alert.matchedAt;
                if (!alreadySent(key)) send(alert, key);
                tx.executeWithoutResult(status -> alerts.findOneById(id).ifPresent(row -> row.mailDue = null));
            } catch (RuntimeException ex) {
                log.warn("Price alert {} delivery failed ({})", id, ex.getClass().getSimpleName());
            }
        }
    }

    // Covers a successful SMTP handoff followed by a failed database acknowledgement.
    private boolean alreadySent(String key) {
        try {
            return redis.isPresent() && Boolean.TRUE.equals(redis.get().hasKey(key));
        } catch (RuntimeException ex) {
            return false;
        }
    }

    private void send(PriceAlert alert, String key) {
        var event = events.findById(alert.eventId).orElse(null);
        if (event == null || !event.getEventDate().atZone(ZoneId.systemDefault()).toInstant().isAfter(clock.instant())) return;
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(users.findById(alert.userId).orElseThrow().getEmail());
        message.setSubject("BookIt · Your price target was reached");
        message.setText(event.getTitle() + " at " + event.getVenue() + " reached a base price of ₹"
                + BigDecimal.valueOf(alert.matchedPaise, 2) + ". Your target was ₹"
                + BigDecimal.valueOf(alert.targetPaise, 2) + ".\n\nPrices and availability can change. "
                + "No seat has been reserved.\n" + webUrl + "/events/" + event.getId());
        smtp.send(message);
        try {
            redis.ifPresent(r -> r.opsForValue().set(key, "1", Duration.ofDays(1)));
        } catch (RuntimeException ex) {
            log.warn("Price alert sent marker unavailable for {}", alert.id);
        }
    }
}
