package com.bookit.backend.messaging;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class BookingNotificationService {

    private static final Logger log = LoggerFactory.getLogger(BookingNotificationService.class);
    private static final int MAX_TRACKED_MESSAGE_IDS = 10_000;

    private final Set<String> processedMessageIds = Collections.newSetFromMap(
            Collections.synchronizedMap(new LinkedHashMap<>(128, 0.75f, false) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
                    return size() > MAX_TRACKED_MESSAGE_IDS;
                }
            }));

    public boolean handleBookingEvent(BookingEventMessage message) {
        if (message == null || message.messageId() == null) {
            log.warn("Ignoring booking event with missing messageId");
            return false;
        }
        if (!processedMessageIds.add(message.messageId())) {
            log.info("Skipping duplicate booking event {} (messageId={})",
                    message.eventType(), message.messageId());
            return false;
        }

        switch (message.eventType()) {
            case BOOKING_CREATED -> log.info(
                    "Booking confirmation ready: bookingId={}, event='{}', user={}, seats={}, total={}",
                    message.bookingId(),
                    message.eventTitle(),
                    message.userEmail(),
                    message.seats(),
                    message.totalPrice()
            );
            case BOOKING_CANCELLED -> log.info(
                    "Booking cancellation ready: bookingId={}, event='{}', user={}, seats={}",
                    message.bookingId(),
                    message.eventTitle(),
                    message.userEmail(),
                    message.seats()
            );
        }
        return true;
    }
}
