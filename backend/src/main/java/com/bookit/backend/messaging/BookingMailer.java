package com.bookit.backend.messaging;

import com.bookit.backend.model.BookingStatus;
import com.bookit.backend.repository.BookingRepository;
import com.bookit.backend.service.EntryService;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.qrcode.QRCodeWriter;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

@Component
@ConditionalOnProperty(name = "app.mail.enabled", havingValue = "true")
class BookingMailer {
    private final JavaMailSender smtp;
    private final BookingRepository bookings;
    private final BookingEmails emails;
    private final EntryService entry;
    private final String from;
    private final TemplateEngine templates = new TemplateEngine();

    BookingMailer(JavaMailSender smtp, BookingRepository bookings, BookingEmails emails,
                  EntryService entry, @Value("${app.mail.from:bookings@bookit.test}") String from) {
        this.smtp = smtp;
        this.bookings = bookings;
        this.emails = emails;
        this.entry = entry;
        this.from = from;
        var resolver = new ClassLoaderTemplateResolver();
        resolver.setCharacterEncoding("UTF-8");
        templates.setTemplateResolver(resolver);
    }

    boolean send(Long id, BookingEventType type) throws Exception {
        // Never use a recipient or QR supplied by a broker message.
        var booking = bookings.findWithDetailsById(id).orElse(null);
        if (booking == null) return false;
        boolean cancelled = type == BookingEventType.BOOKING_CANCELLED;
        if (cancelled != (booking.getStatus() == BookingStatus.CANCELLED)) return false;
        var event = booking.getEvent();
        var context = new Context(Locale.ENGLISH);
        context.setVariable("cancelled", cancelled);
        context.setVariable("id", id);
        context.setVariable("title", event.getTitle());
        context.setVariable("venue", event.getVenue());
        context.setVariable("screen", event.getScreening() == null ? null : event.getScreening().auditorium());
        context.setVariable("date", event.getEventDate().format(
                DateTimeFormatter.ofPattern("EEE, d MMM yyyy · h:mm a", Locale.ENGLISH)));
        context.setVariable("seats", booking.getSeats());
        context.setVariable("total", "₹" + booking.getTotalPrice().toPlainString());
        UUID code = null;
        if (!cancelled) {
            var pass = entry.issue(id, booking.getUser());
            if (pass.state() != EntryService.State.VALID) return false;
            code = pass.code();
            // A delayed purchase receipt must never follow a ticket to another account.
            if (!booking.getBuyerId().equals(booking.getUser().getId())) return false;
            emails.receipt(id).ifPresent(receipt -> {
                context.setVariable("breakdown", receipt.getBreakdown());
                context.setVariable("subtotal", money(receipt.getSubtotal()));
                context.setVariable("discount", money(receipt.getDiscount()));
                context.setVariable("fee", money(receipt.getFee()));
                context.setVariable("tax", money(receipt.getTax()));
                context.setVariable("total", money(receipt.getTotal()));
                context.setVariable("reference", receipt.getPaymentId());
            });
        }

        var message = smtp.createMimeMessage();
        var helper = new MimeMessageHelper(message, !cancelled, "UTF-8");
        helper.setFrom(from);
        helper.setTo(booking.getUser().getEmail());
        helper.setSubject("BookIt · Booking #" + id + (cancelled ? " cancelled" : " confirmed"));
        helper.setText(templates.process("mail/booking.html", context), true);
        if (code != null) helper.addInline("entry", new ByteArrayResource(qr(code)), "image/png");
        smtp.send(message);
        return true;
    }

    private static String money(long paise) {
        return "₹" + BigDecimal.valueOf(paise, 2).toPlainString();
    }

    private static byte[] qr(UUID code) throws Exception {
        var pixels = new QRCodeWriter().encode("bookit:entry:1:" + code, BarcodeFormat.QR_CODE, 360, 360);
        var image = new BufferedImage(360, 360, BufferedImage.TYPE_BYTE_BINARY);
        for (int y = 0; y < 360; y++) {
            for (int x = 0; x < 360; x++) image.setRGB(x, y, pixels.get(x,y) ? 0 : 0xffffff);
        }
        var out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }
}
