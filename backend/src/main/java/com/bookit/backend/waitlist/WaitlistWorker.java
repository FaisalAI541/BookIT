package com.bookit.backend.waitlist;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
class WaitlistWorker {
    private static final Logger log = LoggerFactory.getLogger(WaitlistWorker.class);
    private final WaitlistEntries entries;
    private final WaitlistService service;

    WaitlistWorker(WaitlistEntries entries, WaitlistService service) {
        this.entries = entries;
        this.service = service;
    }

    @Bean
    static ThreadPoolTaskScheduler waitlistScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("waitlist-");
        return scheduler;
    }

    // Redis expiration is passive. Also covers released holds and missed Kafka messages.
    @Scheduled(scheduler = "waitlistScheduler", fixedDelayString = "${app.waitlist.poll-ms:5000}",
            initialDelayString = "${app.waitlist.poll-ms:5000}")
    void sweep() {
        for (Long id : entries.activeEvents()) {
            try {
                service.promote(id);
            } catch (RuntimeException ex) {
                log.warn("Waitlist processing failed for event {} ({})", id, ex.getClass().getSimpleName());
            }
        }
    }
}
