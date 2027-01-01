package com.bookit.backend.transfer;

import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@ConditionalOnExpression("${app.kafka.enabled:true} && ${app.mail.enabled:false}")
class TransferStream {
    private static final String TOPIC = "bookit.ticket.transfers";
    private final KafkaTemplate<String, String> kafka;
    private final TransferMailer mailer;

    TransferStream(KafkaTemplate<String, String> kafka, TransferMailer mailer) {
        this.kafka = kafka;
        this.mailer = mailer;
    }

    @Bean
    static NewTopic transferTopic() {
        return TopicBuilder.name(TOPIC).partitions(3).replicas(1).build();
    }

    @TransactionalEventListener
    public void committed(TransferService.Changed event) {
        String id = event.id().toString();
        try {
            kafka.send(TOPIC, id, id);
        } catch (RuntimeException unavailable) {
            LoggerFactory.getLogger(getClass()).warn("Transfer {} queued for scheduled delivery", id);
        }
    }

    @KafkaListener(topics = TOPIC, groupId = "bookit-transfer-mail")
    void receive(String payload) {
        if (payload == null) return;
        try {
            mailer.deliver(Long.parseLong(payload));
        } catch (NumberFormatException ignored) {
            // Broker messages are only wake-ups. Recipients and status come from the database.
        }
    }
}
