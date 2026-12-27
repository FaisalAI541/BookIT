# Live seat availability

Event detail pages subscribe to one public STOMP topic per show. The server publishes a short change notice and the browser reads the authoritative seat map over HTTP. Seat IDs, tiers and availability still come from the existing API. Only the hold and booking endpoints reserve seats.

## Local setup

Use the usual BookIt backend and frontend startup commands. The frontend needs `npm ci` after pulling the new dependency. There is no separate WebSocket server.

- Allow the browser origin in `CORS_ALLOWED_ORIGINS` (default `http://localhost:3000`).
- The client derives the socket address from `NEXT_PUBLIC_API_URL`. For example, `https://api.example.org` uses `wss://api.example.org/ws/seats`.
- Forward WebSocket upgrades to `/ws/seats` through the proxy, with an idle timeout longer than the 10-second heartbeats.
- Run all backend instances for the same deployment against the same database and Redis. Redis Pub/Sub uses `bookit:seats:changed`. Each process ignores its own messages. Use separate Redis instances for unrelated environments. With `REDIS_ENABLED=false`, delivery and hold storage are local to one backend process.

## Behavior

The server accepts subscriptions to `/topic/events/{eventId}/seats` for numeric IDs. It drops client publications and wildcard subscriptions. A successful hold, release, booking or cancellation sends `changed`. Transactional changes publish after commit. The notice contains no user, payment or hold data.

Holds expire without an explicit write. The seat map includes `nextExpiryInMs`, the server's remaining time until the earliest active hold expires, or null if none exist. The browser refreshes shortly after that deadline. Each new snapshot replaces the timer. This also works after a backend restart without Redis keyspace notifications.

A visible tab reconciles every 15 seconds even when connected, since a Redis or socket message can be missed. Reconnects back off from 1 to 15 seconds. Reconnecting, returning to the tab and coming back online each trigger a fresh read. Multiple changes during a read queue a single follow-up. Failed reads warn the user and block new holds until a refresh succeeds.

## Verification

1. Use two separate browser sessions on the same future event. Wait for **Live seat updates**. Select the same free seat in both, then hold it in one. The other selection should become unavailable before the polling interval.
2. Release the hold and repeat, this time waiting for expiry. For a short local test set `SEAT_HOLD_TTL=10s` on the backend and restart it.
3. Confirm through demo checkout. The seat should become booked. Cancel the unused booking and verify that it becomes available again.
4. Block the WebSocket endpoint while leaving the REST API available. Verify polling and the fallback label. Restore the endpoint and check that live updates resume.
5. Repeat with each session connected to a different backend instance to verify Redis delivery. A different show should receive no change notice.

Run `backend/mvnw -f backend/pom.xml test` and `npm --prefix frontend test` for automated checks.
