package com.bookit.backend.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "true", matchIfMissing = true)
public class KafkaTopicConfig {

    @Bean
    public NewTopic bookingEventsTopic(KafkaProperties kafkaProperties) {
        return TopicBuilder.name(kafkaProperties.getBookingEventsTopic())
                .partitions(3)
                .replicas(1)
                .build();
    }
}
