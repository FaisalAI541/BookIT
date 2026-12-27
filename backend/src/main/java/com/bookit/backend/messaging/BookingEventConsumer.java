package com.bookit.backend.messaging;

import java.util.Optional;
import com.bookit.backend.waitlist.WaitlistService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "true", matchIfMissing = true)
public class BookingEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(BookingEventConsumer.class);

    private final WaitlistService waitlist;
    private final ObjectMapper objectMapper;
    private final Optional<BookingNotificationService> notificationService;

    public BookingEventConsumer(
            ObjectMapper objectMapper,
            Optional<BookingNotificationService> notificationService, WaitlistService waitlist) {
        this.waitlist = waitlist;
        this.objectMapper = objectMapper;
        this.notificationService = notificationService;
    }

    @KafkaListener(
            topics = "${app.kafka.booking-events-topic:bookit.booking.events}",
            groupId = "${app.kafka.consumer-group-id:bookit-notifications}"
    )
    public void onBookingEvent(String payload) {
        try {
            BookingEventMessage message = objectMapper.readValue(payload, BookingEventMessage.class);
            if (message != null && message.messageId() != null) {
                if (message.eventType() == BookingEventType.BOOKING_CANCELLED && message.eventId() != null) {
                    waitlist.promote(message.eventId());
                }
                notificationService.ifPresent(worker -> worker.deliver(message.messageId()));
            }
        } catch (RuntimeException ex) {
            log.warn("Booking event processing failed ({})", ex.getClass().getSimpleName());
        }
    }
}
