package com.bookit.backend.messaging;

import com.bookit.backend.config.KafkaProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "true", matchIfMissing = true)
public class KafkaBookingEventPublisher implements BookingEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(KafkaBookingEventPublisher.class);

    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final KafkaProperties kafkaProperties;

    public KafkaBookingEventPublisher(
            KafkaTemplate<String, String> kafkaTemplate,
            ObjectMapper objectMapper,
            KafkaProperties kafkaProperties) {
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        this.kafkaProperties = kafkaProperties;
    }

    @Override
    public void publish(BookingEventMessage message) {
        try {
            String key = String.valueOf(message.bookingId());
            String payload = objectMapper.writeValueAsString(message);
            kafkaTemplate.send(kafkaProperties.getBookingEventsTopic(), key, payload)
                    .whenComplete((result, ex) -> {
                        if (ex != null) {
                            log.warn("Failed to publish {} for booking {}: {}",
                                    message.eventType(), message.bookingId(), ex.getMessage());
                        } else if (result != null && result.getRecordMetadata() != null) {
                            log.info("Published {} for booking {} to {}-{}@{}",
                                    message.eventType(),
                                    message.bookingId(),
                                    result.getRecordMetadata().topic(),
                                    result.getRecordMetadata().partition(),
                                    result.getRecordMetadata().offset());
                        }
                    });
        } catch (RuntimeException ex) {
            log.warn("Failed to serialize/send {} for booking {}: {}",
                    message.eventType(), message.bookingId(), ex.getMessage());
        }
    }
}
