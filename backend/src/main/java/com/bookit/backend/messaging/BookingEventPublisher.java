package com.bookit.backend.messaging;

public interface BookingEventPublisher {

    void publish(BookingEventMessage message);
}
