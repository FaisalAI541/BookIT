package com.bookit.backend.realtime;

import java.util.Arrays;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class SeatSocketConfig implements WebSocketMessageBrokerConfigurer {
    private static final Pattern TOPIC = Pattern.compile("/topic/events/[1-9][0-9]{0,18}/seats");
    private final String[] origins;

    public SeatSocketConfig(@Value("${app.cors.allowed-origins:http://localhost:3000}") String origins) {
        this.origins = Arrays.stream(origins.split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).toArray(String[]::new);
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws/seats").setAllowedOrigins(origins);
    }

    @Bean
    public ThreadPoolTaskScheduler seatHeartbeats() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("seat-heartbeat-");
        return scheduler;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic/events/")
                .setTaskScheduler(seatHeartbeats()).setHeartbeatValue(new long[]{10000, 10000});
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // The seat map is public. Clients may listen only to a single event per subscription.
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                var headers = message.getHeaders();
                var type = SimpMessageHeaderAccessor.getMessageType(headers);
                if (type == null) return null;
                return switch (type) {
                    case CONNECT, DISCONNECT, HEARTBEAT, UNSUBSCRIBE -> message;
                    case SUBSCRIBE -> {
                        String destination = SimpMessageHeaderAccessor.getDestination(headers);
                        yield destination != null && TOPIC.matcher(destination).matches() ? message : null;
                    }
                    default -> null; // In particular, never forward client SEND frames.
                };
            }
        });
    }
}
