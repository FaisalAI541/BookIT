package com.bookit.backend.messaging;

import com.bookit.backend.dto.CreateBookingRequest;
import com.bookit.backend.model.*;
import com.bookit.backend.repository.EventRepository;
import com.bookit.backend.repository.UserRepository;
import com.bookit.backend.service.BookingService;
import com.bookit.backend.service.EntryService;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import jakarta.mail.Multipart;
import jakarta.mail.internet.MimeMessage;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import static com.bookit.backend.messaging.BookingEmail.State.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:mail;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "app.mail.enabled=true", "app.mail.poll-ms=3600000"
})
class BookingEmailIntegrationTest {
    @Autowired BookingService bookings;
    @Autowired BookingNotificationService worker;
    @Autowired BookingEmails emails;
    @Autowired EntryService entry;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired TransactionTemplate transactions;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean JavaMailSender smtp;
    User buyer;
    Event event;

    @BeforeEach
    void setup() {
        emails.deleteAll();
        buyer = users.save(new User("Buyer", UUID.randomUUID() + "@example.org", "unused", Role.USER));
        event = events.save(new Event("Orbit & <Moon>", "Live", "Cinema", LocalDateTime.now().plusDays(2),
                100, new BigDecimal("250.00")));
        when(smtp.createMimeMessage()).thenAnswer(i -> new JavaMailSenderImpl().createMimeMessage());
    }

    private Long book() {
        return bookings.createBooking(new CreateBookingRequest(event.getId(), 2), buyer).id();
    }

    private MimeMessage sent() throws Exception {
        var captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(smtp).send(captor.capture());
        var message = captor.getValue();
        message.saveChanges();
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo(buyer.getEmail());
        return message;
    }

    @Test
    void receiptContainsExistingPassAndIsDeliveredOnce() throws Exception {
        Long id = book();
        jdbc.update("""
            insert into checkout_payments (hold_id, booking_id, seats, state, subtotal, discount, fee, tax, total, payment_id)
            values ('receipt', ?, 2, 'CONFIRMED', 50000, 5000, 1000, 180, 46180, 'demo_ref')
            """, id);
        UUID code = entry.issue(id, buyer).code();
        var job = emails.findAll().getFirst();
        worker.drain();
        worker.deliver(job.messageId);
        assertThat(emails.findById(job.messageId).orElseThrow().state).isEqualTo(SENT);
        var root = (Multipart) sent().getContent();
        var related = (Multipart) root.getBodyPart(0).getContent();
        assertThat(related.getBodyPart(0).getContent().toString())
                .contains("Orbit &amp; &lt;Moon&gt;", "₹500.00", "₹50.00", "₹10.00", "₹1.80", "₹461.80", "demo_ref");
        assertEntryQr(related, code);
    }

    // These synthetic UUIDs triggered false finder patterns in ZXing's camera detector.
    @ParameterizedTest
    @ValueSource(strings = {
        "329e145d-76a2-437b-b553-d7e6585752e0",
        "c1fc6e31-b613-459d-a79f-5525fd8e6fc8",
        "16f446e1-b468-4416-a1f5-60b9a5fabef3"
    })
    void inlineQrPreservesPassAcrossPatterns(UUID code) throws Exception {
        Long id = book();
        jdbc.update("update bookings set entry_code = ? where id = ?", code, id);
        worker.drain();
        var root = (Multipart) sent().getContent();
        assertEntryQr((Multipart) root.getBodyPart(0).getContent(), code);
    }

    private static void assertEntryQr(Multipart related, UUID code) throws Exception {
        var image = ImageIO.read(related.getBodyPart(1).getInputStream());
        int w = image.getWidth(), h = image.getHeight();
        var pixels = new RGBLuminanceSource(w, h, image.getRGB(0, 0, w, h, null, 0, w));
        // The attachment is a single, axis-aligned PNG. Skip camera scene detection.
        var decoded = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(pixels)),
                Map.of(DecodeHintType.PURE_BARCODE, true));
        assertThat(decoded.getText()).isEqualTo("bookit:entry:1:" + code);
    }

    @Test
    void pollingAndKafkaCannotSendTheSameJobConcurrently() throws Exception {
        book();
        String id = emails.findAll().getFirst().messageId;
        var sending = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        doAnswer(call -> {
            sending.countDown();
            release.await(5, TimeUnit.SECONDS);
            return null;
        }).when(smtp).send(any(MimeMessage.class));
        try (var executor = Executors.newSingleThreadExecutor()) {
            var polling = executor.submit(worker::drain);
            try {
                assertThat(sending.await(5, TimeUnit.SECONDS)).isTrue();
                worker.deliver(id);
            } finally {
                release.countDown();
            }
            polling.get(5, TimeUnit.SECONDS);
        }
        verify(smtp).send(any(MimeMessage.class));
        assertThat(emails.findById(id).orElseThrow().state).isEqualTo(SENT);
    }

    @Test
    void cancellationSuppressesLateTicket() throws Exception {
        bookings.cancelBooking(book(), buyer);
        worker.drain();
        assertThat(emails.findAll()).extracting(row -> row.state).containsExactlyInAnyOrder(SKIPPED, SENT);
        assertThat(sent().getContent().toString()).contains("Booking cancelled").doesNotContain("cid:entry");
    }

    @Test
    void rollbackRemovesJob() {
        transactions.executeWithoutResult(tx -> {
            book();
            assertThat(emails.count()).isOne();
            tx.setRollbackOnly();
        });
        assertThat(emails.count()).isZero();
    }

    @Test
    void failedDeliveryBacksOffThenStops() {
        doThrow(new MailSendException("private")).when(smtp).send(any(MimeMessage.class));
        book();
        for (int attempt = 1; attempt <= 4; attempt++) {
            worker.drain();
            var job = emails.findAll().getFirst();
            assertThat(job.attempts).isEqualTo(attempt);
            assertThat(job.lastError).isEqualTo("MailSendException");
            if (attempt < 4) {
                assertThat(job.state).isEqualTo(RETRY);
                assertThat(job.dueAt).isAfter(Instant.now());
                worker.deliver(job.messageId);
                job.dueAt = Instant.now().minusSeconds(1);
                emails.save(job);
            } else {
                assertThat(job.state).isEqualTo(DEAD);
                assertThat(job.dueAt).isNull();
            }
        }
        worker.drain();
        verify(smtp, times(4)).send(any(MimeMessage.class));
    }
}
