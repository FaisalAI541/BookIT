# Whole-booking ticket transfers

## Try the demo

1. Book a future show. Under **My Bookings**, choose **Transfer tickets** and enter another registered account’s email. Verify the address before sending. The invitation covers every seat in the booking.
2. Open **My Bookings** in the recipient account. Use **Refresh** if the page was already open. Check the show, date and ticket count, then choose **Accept** or **Decline**. The sender can **Withdraw** until acceptance.
3. On acceptance the recipient can open **Show entry QR**. The previous QR and all copies of it immediately become invalid. The buyer keeps their checkout receipt and payment history. A recipient can transfer again or cancel under the existing cancellation policy. Refunds stay tied to the original payment.
4. Refresh either account to see the result under **Transfer history**. Declining, withdrawing or letting an invitation expire leaves ownership unchanged.

The demo identifies recipients by their registered account. Registration does not verify mailbox ownership. Use trusted test accounts. Before real sales, verify email ownership and add invitation rate limits.

## API and consistency

All routes require authentication. Invitations expire at the earlier of 24 hours after creation and showtime in the server time zone. The API checks the deadline on every decision. A scheduled sweep persists up to 100 expirations per run every 60 seconds by default (`app.transfers.poll-ms`).

| Request | Access and effect |
| --- | --- |
| `GET /api/transfers` | Returns only invitations sent or received by the caller, newest first. |
| `POST /api/transfers` | Current owner sends `{"bookingId":42,"email":"guest@example.org"}`. Returns the invitation ID with HTTP 201. |
| `POST /api/transfers/{id}/ACCEPT` | Recipient takes ownership of all seats. |
| `POST /api/transfers/{id}/DECLINE` | Recipient closes the invitation. |
| `POST /api/transfers/{id}/WITHDRAW` | Sender closes the invitation. |

Actions return 204 on success. An unavailable account or self-transfer returns 400. An inaccessible booking or invitation returns 404. Conflicts such as duplicate requests, expired invitations or an ineligible booking return 409.

A booking row lock serializes invitations, acceptance, check-in and cancellation. Operations needing both rows lock the booking first. Only one invitation may be pending per booking. The sender retains admission rights until acceptance. Check-in, cancellation or a partial refund invalidates a pending invitation in the same transaction. Acceptance checks payment status again, changes the owner and rotates the QR code without releasing inventory. A delayed buyer confirmation is skipped if ownership changed.

## Notifications

Enable [booking mail](EMAIL.md) for transfer notices. The latest notice is queued on the transfer row in the same transaction. A committed transfer ID wakes the mail worker via Kafka topic `bookit.ticket.transfers` when Kafka and mail are enabled. No QR codes or email addresses travel on this topic. The scheduled mail poll also handles missed messages and retries. Up to four attempts are made, two minutes apart. A newer state supersedes an unsent notice. SMTP delivery can duplicate after a crash.

The recipient is notified of an invitation, withdrawal or invalidation. Acceptance, decline and expiry notify the sender. The app remains usable with mail disabled.

## Rollout and rollback

Apply [the PostgreSQL migration](sql/ticket-transfers.sql) before rolling out the backend. It adds a nullable original buyer ID, the transfer table and a unique partial index for pending invitations. Local Hibernate update can create the basic schema. Run the migration for the additional PostgreSQL uniqueness safeguard. Deploy all backend instances before exposing the frontend so older instances cannot send stale receipts.

To pause transfers, disable writes to the transfer routes and roll back the UI. Keep the ownership-aware refund and email logic for accepted transfers. Preserve the history and current owners. Dropping the table or restoring old QR codes would break the audit trail or admission rules.

Run `./mvnw test` in backend and `npm test` in frontend. The integration tests exercise actor permissions, QR replacement, refund ownership, delayed email, expiry and competing requests.
