package com.bookit.backend.discovery;

import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
@ConditionalOnProperty(name = "app.kafka.enabled", havingValue = "true", matchIfMissing = true)
class ViewStream {
    private static final String TOPIC = "bookit.discovery.views";
    private static final Logger log = LoggerFactory.getLogger(ViewStream.class);
    private final KafkaTemplate<String, String> kafka;
    private final ObjectMapper mapper;
    private final DiscoveryStore store;

    ViewStream(KafkaTemplate<String, String> kafka, ObjectMapper mapper, DiscoveryStore store) {
        this.kafka = kafka;
        this.mapper = mapper;
        this.store = store;
    }

    @Bean
    static NewTopic discoveryViews() {
        return TopicBuilder.name(TOPIC).partitions(3).replicas(1).config("retention.ms", "604800000").build();
    }

    void publish(DiscoveryStore.View view) {
        try {
            kafka.send(TOPIC, Long.toString(view.userId()), mapper.writeValueAsString(view))
                    .whenComplete((result, error) -> {
                        if (error != null) log.warn("Could not publish discovery view");
                    });
        } catch (RuntimeException ex) {
            log.warn("Discovery stream unavailable");
        }
    }

    @KafkaListener(topics = TOPIC, groupId = "bookit-discovery")
    void receive(String payload) {
        DiscoveryStore.View view;
        try {
            view = mapper.readValue(payload, DiscoveryStore.View.class);
        } catch (RuntimeException ex) {
            log.warn("Ignoring malformed discovery view");
            return;
        }
        if (view != null && view.userId() > 0 && view.eventId() > 0) store.record(view);
    }
}
