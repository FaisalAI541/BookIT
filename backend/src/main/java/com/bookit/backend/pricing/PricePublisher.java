package com.bookit.backend.pricing;

import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "true", matchIfMissing = true)
class PricePublisher {
    private static final Logger log = LoggerFactory.getLogger(PricePublisher.class);
    private static final String TOPIC = "bookit.pricing.changes";
    private final KafkaTemplate<String, String> kafka;
    private final ObjectMapper mapper;

    PricePublisher(KafkaTemplate<String, String> kafka, ObjectMapper mapper) {
        this.kafka = kafka;
        this.mapper = mapper;
    }

    @Bean
    static NewTopic priceChanges() {
        return TopicBuilder.name(TOPIC).partitions(3).replicas(1).build();
    }

    @TransactionalEventListener
    public void publish(PriceChange change) {
        if (change.currentPaise() == change.previousPaise()) return;
        try {
            kafka.send(TOPIC, change.eventId().toString(), mapper.writeValueAsString(change))
                    .whenComplete((result, error) -> {
                        if (error != null) log.warn("Could not publish price for event {}", change.eventId());
                    });
        } catch (RuntimeException ex) {
            log.warn("Price stream unavailable for event {}", change.eventId());
        }
    }
}
