# BookIt test checkout

This branch supports free bookings, a local simulator and Razorpay **test mode only**. Paid checkout defaults to disabled. Do not deploy the simulator or test receipts for real ticket sales.

## Local walkthrough

Start the existing database, Redis and Kafka services with `docker compose up -d`. In one terminal run the backend from the repository root.

```sh
cd backend
APP_PAYMENTS_MODE=demo ./mvnw spring-boot:run
```

In another terminal run `cd frontend && npm ci && npm run dev`. Sign in, select seats and choose **Continue to checkout**. The seat hold keeps its original expiry. Try BOOK10, simulate failure, retry with the same order, download the PDF and check **My Bookings → Tickets & payments**. Demo confirmations write ordinary bookings and consume seats in the configured database. Use disposable inventory. Cancellation releases seats and flags paid orders for refund review.

The illustrative pricing model uses integer paise. BOOK10 discounts ticket value by 10% up to ₹100. Each paid ticket adds ₹20 and 18% sample GST on the fee. Free tickets incur no fee. Treat these values as demo assumptions requiring commercial and tax review. The server locks [ticket prices](PRICING.md) when the hold starts and freezes the full quote when it creates an order.

## Razorpay sandbox

Provide the following environment variables to the backend process only. Keep secrets out of Git, browser variables, logs and screenshots.

- `APP_PAYMENTS_MODE=razorpay`
- `RAZORPAY_KEY_ID` with a test key beginning with `rzp_test_`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET` matching the test webhook configuration

Configure test auto-capture and an HTTPS webhook pointing to `/api/payments/webhook` for payment capture, payment failure, order paid and refund processed events. Follow the [checkout guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), [webhook guide](https://razorpay.com/docs/webhooks/validate-test/) and [order payments API](https://razorpay.com/docs/api/payments/fetch-payments-orders/). Razorpay Checkout controls which payment methods the account supports.

Use **Check payment status** after a lost callback. Reconciliation fetches the provider order payments, checks the order, amount, currency and capture status and uses a database lock for a single confirmation per hold. A late capture after expiry or release needs manual review. Refunds are tracked, not automatically issued. Initiate any approved test refund in the Razorpay sandbox dashboard and refresh the transaction to verify the result. A full refund cancels an unused ticket. After check-in the refund is recorded and the seats stay occupied. A partial refund blocks entry pending review.

## Verification and rollout

Run `cd backend && ./mvnw test` for simulated provider integration tests and `cd frontend && npm run lint && npm test && npm run build` for frontend checks. The original booking test suite enables the legacy direct-booking endpoint in its test configuration only. Keep `app.booking.legacy-direct` disabled in deployed environments.

The development database uses Hibernate schema updates. A production rollout needs a reviewed migration for checkout_payments with a primary key on hold_id and unique order_id, payment_id and booking_id, provider sandbox acceptance, automated exception and refund handling, and a production admission policy. The PDF contains a single-use [demo entry pass](ENTRY.md).

## Venue pricing

The event price is the Regular rate. Premium adds 25% and VIP adds 50%, rounded half up to the nearest paise per ticket before discounts and fees. Free events, general admission, seated venues with fewer than three rows and section layouts with fewer than four places keep one rate.

| Layout | VIP | Premium | Regular |
| --- | --- | --- | --- |
| Cinema | Rear rows | Middle rows | Front rows |
| Stage | Front rows | Middle rows | Rear rows |
| Stadium | Pavilion | East and West stands | North stand |
| Concert or grounds | Fan Pit | East and West stands or lawns | Floor or General |

The server selects the layout from the category and venue name. Rows contain eight seats. Each end gets a third of the rows rounded down, with the remaining rows in the middle. Section layouts interleave seat IDs across four zones. Availability never shifts the tier boundaries.

The seat map returns pricing bands with inclusive first and last seat IDs, a stride between matching IDs, and a unit price in paise. Checkout uses held IDs to calculate the subtotal. Existing orders retain their stored amounts. For databases managed outside Hibernate, add the nullable column `checkout_payments.breakdown varchar(255)` before rollout. Older receipts display the ticket subtotal without a tier breakdown.
