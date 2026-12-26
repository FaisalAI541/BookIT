package com.bookit.backend.waitlist;

import com.bookit.backend.hold.SeatHoldStore;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import java.time.Clock;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "true")
class OfferMailer {
    private static final Logger log = LoggerFactory.getLogger(OfferMailer.class);
    private final WaitlistEntries entries;
    private final EventRepository events;
    private final UserRepository users;
    private final SeatHoldStore holds;
    private final JavaMailSender smtp;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final String from;
    private final String webUrl;

    OfferMailer(WaitlistEntries entries, EventRepository events, UserRepository users, SeatHoldStore holds,
                JavaMailSender smtp, TransactionTemplate tx, Clock clock,
                @Value("${app.mail.from:bookings@bookit.test}") String from,
                @Value("${app.web-url:http://localhost:3000}") String webUrl) {
        this.entries = entries;
        this.events = events;
        this.users = users;
        this.holds = holds;
        this.smtp = smtp;
        this.tx = tx;
        this.clock = clock;
        this.from = from;
        this.webUrl = webUrl;
    }

    @Scheduled(scheduler = "mailScheduler", fixedDelayString = "${app.mail.poll-ms:5000}",
            initialDelayString = "${app.mail.poll-ms:5000}")
    void sendDue() {
        for (Long id : entries.due(clock.instant())) {
            try {
                var offer = tx.execute(status -> {
                    var row = entries.findOneById(id).orElse(null);
                    var now = clock.instant();
                    if (row == null || row.notifyAt == null || row.notifyAt.isAfter(now)
                            || !row.expiresAt.isAfter(now)) return null;
                    // Lease the notification before SMTP so competing workers skip it.
                    row.notifyAt = ++row.attempts < 4 ? now.plusSeconds(60) : null;
                    return row;
                });
                if (offer == null) continue;
                var event = events.findById(offer.eventId).orElseThrow();
                var message = new SimpleMailMessage();
                message.setFrom(from);
                message.setTo(users.findById(offer.userId).orElseThrow().getEmail());
                message.setSubject("BookIt · Your waitlist ticket is ready");
                var deadline = offer.expiresAt.atZone(ZoneId.systemDefault())
                        .format(DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm:ss z"));
                message.setText("One ticket for " + event.getTitle() + " is held for you until " + deadline
                        + ". Sign in and finish checkout before the deadline.\n\n" + webUrl + "/bookings");
                if (holds.getHold(offer.holdId).isEmpty()) continue;
                smtp.send(message);
                tx.executeWithoutResult(status -> entries.findOneById(id).ifPresent(row -> row.notifyAt = null));
            } catch (RuntimeException ex) {
                log.warn("Waitlist email failed for entry {} ({})", id, ex.getClass().getSimpleName());
            }
        }
    }
}
