# Booking emails

Email is off by default. For a local demo, start the dependencies from the repository root, then start the backend with email and simulated payments enabled.

```sh
docker compose --profile mail up -d
cd backend
APP_MAIL_ENABLED=true APP_PAYMENTS_MODE=demo ./mvnw spring-boot:run
```

Complete a demo purchase in BookIt and open [Mailpit](http://127.0.0.1:8025). Check the total against checkout and compare the QR with My Bookings by decoding it. Scanning at the staff gate consumes the pass for the entire group. Cancel an unused booking to see the cancellation notice and invalidate its QR.

Mailpit listens on loopback for SMTP on port 1025 and its inbox on 8025. Anyone with inbox access can use valid passes. Use test addresses and keep the inbox private. The defaults use `bookings@bookit.test` as sender. Keep SMTP credentials outside Git.

## Delivery and recovery

1. With email enabled, the booking transaction writes one row to `booking_emails` per booking and event type. Rolling back the booking removes its job too.
2. After commit, the Kafka consumer uses the message ID to find the job. A separate worker checks up to 25 due jobs every five seconds, including when Kafka is unavailable.
3. A row lock protects the claim. The worker releases it before SMTP, loads the buyer and payment from the database and checks the current pass. A stale confirmation becomes `SKIPPED`. A cancellation never includes a QR.
4. A successful SMTP handoff becomes `SENT`. Failures retry after 30, 60 and 120 seconds. Four attempts exhaust the job (`DEAD`). A crashed worker's claim expires after two minutes. A crash after SMTP acceptance but before saving `SENT` can cause duplicate delivery.

Inspect recent jobs in PostgreSQL with this query.

```sql
SELECT booking_id, event_type, state, attempts, due_at, sent_at, last_error
FROM booking_emails ORDER BY created_at DESC LIMIT 25;
```

The local Hibernate update setting creates the table and index. For a managed database, provision the schema before enabling the feature. To pause delivery, restart all backend instances with `APP_MAIL_ENABLED=false`. Existing pending jobs resume when enabled again. Bookings made while disabled receive no backfill.

Run `./mvnw test` in `backend` to exercise queue transactions, concurrent claims, receipt rendering, QR decoding, cancellation and retry limits with H2 and a mocked SMTP sender.
