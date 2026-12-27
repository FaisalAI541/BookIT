package com.bookit.backend.realtime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class SeatUpdates {
    private static final Logger log = LoggerFactory.getLogger(SeatUpdates.class);
    private final SimpMessagingTemplate broker;

    public SeatUpdates(SimpMessagingTemplate broker) {
        this.broker = broker;
    }

    // Wait for the database commit. Explicit releases have no DB transaction.
    @TransactionalEventListener(fallbackExecution = true)
    public void local(SeatChange change) {
        try {
            broker.convertAndSend("/topic/events/" + change.eventId() + "/seats", "changed");
        } catch (RuntimeException ex) {
            log.warn("Seat notification failed for event {}", change.eventId(), ex);
        }
    }
}
