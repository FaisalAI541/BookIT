package com.bookit.backend.realtime;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.ExecutorSubscribableChannel;
import org.springframework.messaging.support.MessageBuilder;

class SeatSocketConfigTest {
    private static class Inbound extends ChannelRegistration {
        ChannelInterceptor filter() {
            return getInterceptors().getFirst();
        }
    }

    private Message<byte[]> frame(SimpMessageType type, String destination) {
        var headers = SimpMessageHeaderAccessor.create(type);
        headers.setDestination(destination);
        return MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
    }

    @Test
    void clientsMaySubscribeToOneShowButCannotBroadcastOrUseWildcards() {
        var inbound = new Inbound();
        new SeatSocketConfig("http://localhost:3000").configureClientInboundChannel(inbound);
        var channel = new ExecutorSubscribableChannel();
        var filter = inbound.filter();
        String topic = "/topic/events/27/seats";
        var subscription = frame(SimpMessageType.SUBSCRIBE, topic);
        assertThat(filter.preSend(subscription, channel)).isSameAs(subscription);
        assertThat(filter.preSend(frame(SimpMessageType.MESSAGE, topic), channel)).isNull();
        for (String path : new String[]{"/topic/events/*/seats", "/topic/**", "/topic/events/27/private"}) {
            assertThat(filter.preSend(frame(SimpMessageType.SUBSCRIBE, path), channel)).isNull();
        }
    }
}
