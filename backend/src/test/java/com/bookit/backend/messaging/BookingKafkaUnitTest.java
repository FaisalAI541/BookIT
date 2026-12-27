package com.bookit.backend.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.bookit.backend.waitlist.WaitlistService;
import com.bookit.backend.config.KafkaProperties;
import com.bookit.backend.model.BookingStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.kafka.core.KafkaTemplate;
import tools.jackson.databind.ObjectMapper;

class BookingKafkaUnitTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @SuppressWarnings("unchecked")
    void publisherSendsJsonKeyedByBookingIdAndSurvivesBrokerErrors() {
        KafkaTemplate<String, String> kafkaTemplate = mock(KafkaTemplate.class);
        KafkaProperties properties = new KafkaProperties();
        properties.setBookingEventsTopic("bookit.booking.events");
        KafkaBookingEventPublisher publisher =
                new KafkaBookingEventPublisher(kafkaTemplate, objectMapper, properties);

        BookingEventMessage message = sampleMessage("msg-1", BookingEventType.BOOKING_CREATED, BookingStatus.CONFIRMED);
        when(kafkaTemplate.send(eq("bookit.booking.events"), eq("99"), org.mockito.ArgumentMatchers.anyString()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("broker down")));

        assertThatCode(() -> publisher.publish(message)).doesNotThrowAnyException();

        ArgumentCaptor<String> payloadCaptor = ArgumentCaptor.forClass(String.class);
        verify(kafkaTemplate).send(eq("bookit.booking.events"), eq("99"), payloadCaptor.capture());

        BookingEventMessage decoded = objectMapper.readValue(payloadCaptor.getValue(), BookingEventMessage.class);
        assertThat(decoded).isEqualTo(message);
    }

    @Test
    void consumerDispatchesOnlyTheJobIdAndIgnoresMalformedJson() {
        BookingNotificationService notificationService = mock(BookingNotificationService.class);
        var waitlist = mock(WaitlistService.class);
        BookingEventConsumer consumer = new BookingEventConsumer(objectMapper, java.util.Optional.of(notificationService), waitlist);

        BookingEventMessage message = sampleMessage("msg-2", BookingEventType.BOOKING_CANCELLED, BookingStatus.CANCELLED);
        String payload = objectMapper.writeValueAsString(message);

        assertThatCode(() -> consumer.onBookingEvent(payload)).doesNotThrowAnyException();
        assertThatCode(() -> consumer.onBookingEvent("{not-json")).doesNotThrowAnyException();
        verify(notificationService).deliver("msg-2");
        verify(waitlist).promote(12L);
        org.mockito.Mockito.verifyNoMoreInteractions(notificationService);
    }

    private static BookingEventMessage sampleMessage(
            String messageId,
            BookingEventType type,
            BookingStatus status) {
        return new BookingEventMessage(
                messageId,
                type,
                99L,
                12L,
                "Kafka Summit",
                5L,
                "alice@example.com",
                2,
                new BigDecimal("1998.00"),
                status,
                Instant.parse("2026-12-18T17:00:00Z")
        );
    }
}
