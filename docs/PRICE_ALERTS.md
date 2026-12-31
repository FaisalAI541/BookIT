# Ticket price alerts

Sign in, open a show and choose **Set a price alert** in the booking summary. Enter a positive rupee amount below the current base price. The alert fires once when the base price falls to or below that target. Seat upgrades, fees, taxes and coupons are excluded. A match reserves no seats and the fare can change again.

Use the bell to open **My price alerts** at `/alerts`. Follow the show link to edit a target, stop tracking, mark a match as read, or dismiss it. You can create another alert after a match. Pending alerts disappear when the show starts. A fixed-price show may never drop, and current demand rules cannot reduce a fare below its original base.

## Delivery

- Alert creation and price changes use the same event row lock. PostgreSQL enforces one active alert per account and event. Matching rows become unread notifications in the price change transaction. A rollback undoes the match.
- The bell subscribes to existing public seat invalidations for tracked shows. It fetches private notifications through the authenticated API and refreshes every 30 seconds while visible. No account IDs or targets are sent through public topics.
- Email is optional. Follow [the Mailpit setup](EMAIL.md) and set `APP_WEB_URL` to the frontend origin if it differs from `http://localhost:3000`. Matches recorded while email is disabled are in-app only.
- A Kafka price drop on `bookit.pricing.changes` wakes the email worker. The scheduled worker also checks for missed events and retries. PostgreSQL claims a delivery for two minutes, with four total attempts. A one-day Redis marker helps avoid resending after an SMTP success and failed database acknowledgement. A crash before recording success can still cause a duplicate. Dismissing a match removes its pending email, though an in-flight message may still arrive.

## Authenticated API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/price-alerts` | Current account’s alerts, matches and email setting |
| PUT | `/api/price-alerts/events/{eventId}` | Create or update the active target with `{"targetPaise":50000}` for ₹500 |
| POST | `/api/price-alerts/{id}/read` | Mark a matched alert as read |
| DELETE | `/api/price-alerts/{id}` | Remove an active or completed alert |

## Rollout and verification

Requires [dynamic pricing](PRICING.md). For managed PostgreSQL apply [the additive migration](sql/price-alerts.sql) before deploying. Local Hibernate schema updates create the table automatically. To roll back, stop the alert workers and restore the previous application while retaining the table. A rollback stops matching new drops.

With a ten-seat show priced at ₹500 and default demand bands enabled, confirm four seats. Set an alert for ₹500 when the live base is ₹550. Cancel one seat to return to 30% occupancy. Verify a single unread notification and, when enabled, one message in Mailpit. Mark it read and confirm the badge clears.
