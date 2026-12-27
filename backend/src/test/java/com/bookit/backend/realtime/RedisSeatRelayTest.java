package com.bookit.backend.realtime;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;

class RedisSeatRelayTest {
    @Test
    void notifiesOtherInstancesWithoutEchoingOrForwardingPrivateData() {
        var redis = mock(StringRedisTemplate.class);
        var broker = mock(SimpMessagingTemplate.class);
        var updates = new SeatUpdates(broker);
        var sender = new RedisSeatRelay(redis, updates);
        var receiver = new RedisSeatRelay(redis, updates);
        sender.publish(new SeatChange(42));
        var message = ArgumentCaptor.forClass(String.class);
        verify(redis).convertAndSend(eq("bookit:seats:changed"), message.capture());
        sender.receive(message.getValue());
        receiver.receive("bad-data");
        receiver.receive("sender:/topic/other");
        verifyNoInteractions(broker);
        receiver.receive(message.getValue());
        verify(broker).convertAndSend("/topic/events/42/seats", "changed");
        verifyNoMoreInteractions(redis, broker);
    }
}
