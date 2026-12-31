package com.bookit.backend.alerts;

import com.bookit.backend.pricing.PriceChange;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnExpression("${app.kafka.enabled:true} && ${app.mail.enabled:false}")
class AlertConsumer {
    private final AlertMailer mailer;
    private final ObjectMapper mapper;

    AlertConsumer(AlertMailer mailer, ObjectMapper mapper) {
        this.mailer = mailer;
        this.mapper = mapper;
    }

    @KafkaListener(topics = "bookit.pricing.changes", groupId = "bookit-price-alerts")
    void receive(String payload) {
        PriceChange change;
        try {
            change = mapper.readValue(payload, PriceChange.class);
        } catch (RuntimeException malformed) {
            return;
        }
        // Only committed database matches can produce email, even on replay.
        if (change != null && change.eventId() != null && change.currentPaise() < change.previousPaise()) {
            mailer.wake(change.eventId());
        }
    }
}
