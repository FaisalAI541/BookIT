package com.bookit.backend.messaging;

import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import static com.bookit.backend.messaging.BookingEmail.State.*;

@Service
@EnableScheduling
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "true")
public class BookingNotificationService {
    private static final Logger log = LoggerFactory.getLogger(BookingNotificationService.class);
    private static final int MAX_ATTEMPTS = 4;
    private final BookingEmails emails;
    private final BookingMailer mailer;
    private final TransactionTemplate transactions;
    private final Clock clock;

    BookingNotificationService(BookingEmails emails, BookingMailer mailer, TransactionTemplate transactions, Clock clock) {
        this.emails = emails;
        this.mailer = mailer;
        this.transactions = transactions;
        this.clock = clock;
    }

    // Synchronous application event: the job commits or rolls back with the booking.
    @EventListener
    public void enqueue(BookingEventMessage message) {
        emails.save(new BookingEmail(message));
    }

    @Bean
    static ThreadPoolTaskScheduler mailScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("booking-mail-");
        return scheduler;
    }

    // Kafka normally wakes the worker. Polling also covers missed messages and retries.
    @Scheduled(scheduler = "mailScheduler", fixedDelayString = "${app.mail.poll-ms:5000}",
            initialDelayString = "${app.mail.poll-ms:5000}")
    public void drain() {
        for (String id : emails.due(clock.instant())) {
            try {
                deliver(id);
            } catch (RuntimeException ex) {
                log.warn("Email job {} could not finish ({})", id, ex.getClass().getSimpleName());
            }
        }
    }

    public void deliver(String id) {
        // Claim under a short row lock. Never hold a database connection during SMTP.
        BookingEmail job = transactions.execute(tx -> {
            var row = emails.findByMessageId(id).orElse(null);
            var now = clock.instant();
            if (row == null || row.dueAt == null || row.dueAt.isAfter(now)) return null;
            if (row.attempts >= MAX_ATTEMPTS) {
                row.state = DEAD;
                row.lastError = "LeaseExpired";
                row.dueAt = null;
                return null;
            }
            row.attempts++;
            row.state = SENDING;
            row.dueAt = now.plusSeconds(120);
            return row;
        });
        if (job == null) return;

        job.dueAt = null;
        job.lastError = null;
        try {
            job.state = mailer.send(job.bookingId, job.eventType) ? SENT : SKIPPED;
            if (job.state == SENT) job.sentAt = clock.instant();
        } catch (Exception ex) {
            // SMTP exception messages may contain addresses or connection details.
            job.lastError = ex.getClass().getSimpleName();
            job.state = job.attempts >= MAX_ATTEMPTS ? DEAD : RETRY;
            if (job.state == RETRY) job.dueAt = clock.instant().plusSeconds(30L << (job.attempts - 1));
            log.warn("Booking email {} attempt {} ended in {} ({})", id, job.attempts, job.state, job.lastError);
        }
        emails.save(job);
    }
}
