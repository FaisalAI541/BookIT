package com.bookit.backend.realtime;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.transaction.event.TransactionalEventListener;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "app.redis.enabled", havingValue = "true", matchIfMissing = true)
public class RedisSeatRelay {
    private static final Logger log = LoggerFactory.getLogger(RedisSeatRelay.class);
    private static final String CHANNEL = "bookit:seats:changed";
    private final String sender = UUID.randomUUID() + ":";
    private final StringRedisTemplate redis;
    private final SeatUpdates updates;

    public RedisSeatRelay(StringRedisTemplate redis, SeatUpdates updates) {
        this.redis = redis;
        this.updates = updates;
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void publish(SeatChange change) {
        try {
            redis.convertAndSend(CHANNEL, sender + change.eventId());
        } catch (RuntimeException ex) {
            // The hold or booking already succeeded. Remote clients also poll for missed updates.
            log.warn("Could not relay seat change for event {}", change.eventId(), ex);
        }
    }

    @Bean
    RedisMessageListenerContainer seatListeners(RedisConnectionFactory connections) {
        var container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connections);
        container.addMessageListener((message, pattern) ->
                receive(new String(message.getBody(), StandardCharsets.UTF_8)), new ChannelTopic(CHANNEL));
        return container;
    }

    void receive(String payload) {
        // This instance already notified its own subscribers. Never republish remote changes.
        if (payload.startsWith(sender)) return;
        int separator = payload.indexOf(':');
        if (separator < 1) return;
        try {
            long id = Long.parseLong(payload.substring(separator + 1));
            if (id > 0) updates.local(new SeatChange(id));
        } catch (NumberFormatException ignored) {
            // Ignore malformed notifications on this shared channel.
        }
    }
}
