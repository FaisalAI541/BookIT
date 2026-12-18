package com.bookit.backend.messaging;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "false")
public class InMemoryBookingEventPublisher implements BookingEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(InMemoryBookingEventPublisher.class);
    private final List<BookingEventMessage> publishedEvents = Collections.synchronizedList(new ArrayList<>());

    @Override
    public void publish(BookingEventMessage message) {
        publishedEvents.add(message);
        log.debug("Recorded booking event {} for booking {} (Kafka disabled)",
                message.eventType(), message.bookingId());
    }

    public List<BookingEventMessage> getPublishedEvents() {
        synchronized (publishedEvents) {
            return List.copyOf(publishedEvents);
        }
    }

    public void clear() {
        publishedEvents.clear();
    }
}
