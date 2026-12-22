# BookIt demo check-in

Use disposable bookings with [test checkout](CHECKOUT.md). Demo payments can create working demo passes. Keep this environment separate from real ticket sales.

## Walkthrough

1. Book one or more seats. Open **Show entry QR** at checkout or in **My Bookings**. Download the ticket PDF from checkout. The phone display and PDF share a single code. Keep copies private because whoever presents the code first can use it.
2. Sign in on another device as an admin and choose **Admin → Check in guests** beside the event. A staff account can open **Check-in** at `/entry` and select the show. Check the date, venue and auditorium.
3. Wait for the entire group. Select **Start camera** and point it at the QR. The browser needs camera permission and HTTPS or localhost. For a second device use a reachable HTTPS frontend and API with the frontend origin allowed by the backend. Alternatively choose **Use QR image** with a screenshot or photo. Image decoding happens on the device. Both methods need an online server.
4. Admit guests only after the green **Admit** result. One scan admits all seats in a booking. If the connection drops, retry and check the original timestamp on any duplicate result. Use **Scan next ticket** to restart the camera.
5. Check attendance in **Admin** or on the scanner. Counts use seats in confirmed bookings and exclude cancelled bookings, pending holds and seeded occupancy. They refresh every 15 seconds and after a successful scan on that scanner.

## Admission rules

The server checks the selected event, booking status, previous check-in and payment review state. It serializes admission and cancellation on the booking row. It records the time and operator ID. A checked-in booking cannot be cancelled or resold. An unused printed ticket stops working after cancellation or a refund. A partial refund blocks entry pending review.

For testing future shows, scanning opens immediately upon confirmation. It closes six hours after the start, interpreted in the server's local time zone. Events currently have no end time. A real venue would need a defined opening and closing window, staff assignments per event and live payment controls.

## Roles and database

Registration creates a USER. Both STAFF and ADMIN can scan all shows and see attendance. Only ADMIN can manage events. Only the booking owner can request its QR. No staff accounts are seeded. For a local demo, use an existing admin or assign STAFF to a dedicated registered gate account in the database and sign in again.

Hibernate updates the development schema. For a managed PostgreSQL schema, review the following before deployment. Older databases may have a role constraint that excludes STAFF. Verify its name and allowed values before replacing it. No ticket backfill is required. The first owner request creates a code for a qualifying older booking.

```sql
BEGIN;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS entry_code uuid;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_by bigint;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_entry_code_uq ON bookings (entry_code);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('USER', 'STAFF', 'ADMIN'));
COMMIT;
```

## API

| Endpoint | Access | Result |
| --- | --- | --- |
| `POST /api/bookings/{id}/pass` | Owner | Pass state and a code only while valid |
| `POST /api/entry/scan` | STAFF or ADMIN | Send `eventId` and the decoded UUID in `code`. Only `ADMITTED` grants entry. |
| `GET /api/entry/attendance` | STAFF or ADMIN | Confirmed and admitted guest counts by event ID. Events without confirmed bookings have zero counts. |

The QR carries the prefix `bookit:entry:1:` and an opaque random UUID. Keep credentials out of URLs and logs.
