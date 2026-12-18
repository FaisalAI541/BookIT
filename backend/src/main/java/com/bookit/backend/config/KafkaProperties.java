package com.bookit.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.kafka")
public class KafkaProperties {

    private boolean enabled = true;
    private String bookingEventsTopic = "bookit.booking.events";
    private String consumerGroupId = "bookit-notifications";

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getBookingEventsTopic() {
        return bookingEventsTopic;
    }

    public void setBookingEventsTopic(String bookingEventsTopic) {
        this.bookingEventsTopic = bookingEventsTopic;
    }

    public String getConsumerGroupId() {
        return consumerGroupId;
    }

    public void setConsumerGroupId(String consumerGroupId) {
        this.consumerGroupId = consumerGroupId;
    }
}
