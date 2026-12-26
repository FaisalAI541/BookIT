# Sold-out show waitlist

Sign in, open a sold-out show and choose **Join waitlist** in the booking summary. Each account can queue once per show for one automatically assigned ticket. Check **My Bookings** or the show page for a position and, when selected, a countdown and checkout link. Review the seat and price before paying. Joining never charges the buyer.

The countdown starts when the server creates the hold and lasts ten minutes or until showtime, whichever comes first. Leaving releases an active offer. An expired offer loses its place. Anyone still interested can rejoin at the back while the show is full.

## Local walkthrough

1. Follow [the Mailpit setup](EMAIL.md) with simulated payments and run the frontend. For a frontend outside localhost port 3000, set `APP_WEB_URL` to its origin before starting the backend.
2. Create a future one-seat show as an admin. Buy the ticket with a test account.
3. Join with two other accounts in separate browser sessions. Confirm positions 1 and 2, then cancel the original booking.
4. Check [Mailpit](http://127.0.0.1:8025) and My Bookings for the first offer. Release it or let the timer run out. The second buyer should now be able to complete checkout.

## API

All requests require a bearer token. Ownership comes from the authenticated user.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/waitlist` | Current user's waiting positions and active offers |
| POST | `/api/waitlist/{eventId}` | Join or return the existing entry without changing its place |
| DELETE | `/api/waitlist/{eventId}` | Leave and release an outstanding offer |

A positive position counts waiting buyers only. Position zero includes a hold ID and expiry for regular checkout. An available show, a started event or an existing ordinary hold returns 409 on join.

## Allocation and recovery

- Joins and promotions lock the same PostgreSQL event row as ordinary seat allocation. Generated entry IDs preserve join order per show. A unique event and user pair prevents duplicate membership.
- A Kafka cancellation triggers a check against current inventory. The scheduler also checks every five seconds by default (`app.waitlist.poll-ms`) for missed events, released holds and expiry. Each pass considers up to 25 waiting buyers per show. Existing holds remain usable while new allocations wait for the queue.
- Each offer uses the existing Redis seat hold and checkout ownership checks. Transaction rollback attempts to undo changes to Redis. A process crash between Redis and PostgreSQL writes can leave a temporary hold until its TTL expires. Loss of Redis data invalidates outstanding offers.
- With `APP_MAIL_ENABLED=true`, the mail worker sends a link to My Bookings and retries failed sends up to three times at one-minute intervals while the offer is active. SMTP acceptance followed by a crash can cause a duplicate. Email is optional. The app works with mail disabled.
- Local Hibernate schema updates add `waitlist_entries`. For managed databases, provision the table and indexes before deploying. To roll back, drain active offers first and retain the table. Older application versions do not enforce waitlist priority.
