package com.bookit.backend.cache;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

public final class CacheInvalidation {

    private CacheInvalidation() {
    }

    public static void evictEventAfterCommit(EventCache eventCache, Long eventId) {
        runAfterCommit(() -> eventCache.evictEvent(eventId));
    }

    public static void evictAllAfterCommit(EventCache eventCache) {
        runAfterCommit(eventCache::evictAll);
    }

    private static void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
