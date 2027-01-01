package com.bookit.backend.transfer;

import com.bookit.backend.repository.UserRepository;
import java.time.Clock;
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
class TransferMailer {
    private final Transfers transfers;
    private final UserRepository users;
    private final JavaMailSender smtp;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final String from;
    private final String webUrl;

    TransferMailer(Transfers transfers, UserRepository users, JavaMailSender smtp, TransactionTemplate tx,
                   Clock clock, @Value("${app.mail.from:bookings@bookit.test}") String from,
                   @Value("${app.web-url:http://localhost:3000}") String webUrl) {
        this.transfers = transfers;
        this.users = users;
        this.smtp = smtp;
        this.tx = tx;
        this.clock = clock;
        this.from = from;
        this.webUrl = webUrl;
    }

    @Scheduled(scheduler = "mailScheduler", fixedDelayString = "${app.mail.poll-ms:5000}",
            initialDelayString = "${app.mail.poll-ms:5000}")
    void drain() {
        transfers.due(clock.instant()).forEach(this::deliver);
    }

    void deliver(Long id) {
        try {
            var notice = tx.execute(status -> {
                var t = transfers.findOneById(id).orElse(null);
                var now = clock.instant();
                if (t == null || t.mailDue == null || t.mailDue.isAfter(now)) return null;
                if (t.state == TicketTransfer.State.PENDING && !now.isBefore(t.expiresAt)) return null;
                t.mailDue = ++t.attempts < 4 ? now.plusSeconds(120) : null;
                return t;
            });
            if (notice == null) return;
            boolean toSender = switch (notice.state) {
                case ACCEPTED, DECLINED, EXPIRED -> true;
                default -> false;
            };
            var message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(users.findById(toSender ? notice.senderId : notice.recipientId).orElseThrow().getEmail());
            message.setSubject("BookIt · Ticket transfer #" + id);
            String detail = switch (notice.state) {
                case PENDING -> "You have a ticket invitation. Accept or decline by " + notice.expiresAt + ".";
                case ACCEPTED -> "Your transfer was accepted. Your previous QR code is no longer valid.";
                case DECLINED -> "Your ticket invitation was declined.";
                case EXPIRED -> "Your ticket invitation expired.";
                case WITHDRAWN -> "The sender withdrew this invitation.";
                case INVALIDATED -> "This booking is no longer available for transfer.";
            };
            message.setText(detail + "\nOpen My Bookings for the latest status.\n" + webUrl + "/bookings");
            smtp.send(message);
            // A response can queue a newer notice while SMTP is in flight.
            tx.executeWithoutResult(status -> transfers.findOneById(id)
                    .filter(t -> t.state == notice.state).ifPresent(t -> t.mailDue = null));
        } catch (RuntimeException failure) {
            LoggerFactory.getLogger(getClass()).warn("Transfer {} mail failed ({})", id, failure.getClass().getSimpleName());
        }
    }
}
