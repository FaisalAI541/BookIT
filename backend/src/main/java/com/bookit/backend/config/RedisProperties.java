package com.bookit.backend.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.redis")
public class RedisProperties {

    private boolean enabled = true;
    private Duration eventCacheTtl = Duration.ofMinutes(5);
    private Duration seatHoldTtl = Duration.ofMinutes(5);

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public Duration getEventCacheTtl() {
        return eventCacheTtl;
    }

    public void setEventCacheTtl(Duration eventCacheTtl) {
        this.eventCacheTtl = eventCacheTtl;
    }

    public Duration getSeatHoldTtl() {
        return seatHoldTtl;
    }

    public void setSeatHoldTtl(Duration seatHoldTtl) {
        this.seatHoldTtl = seatHoldTtl;
    }
}
