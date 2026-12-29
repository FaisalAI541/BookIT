# Demand pricing

Open **Admin → Manage pricing** beside a show. Enable demand pricing, choose whole percentages of the original base price and save. Prices must stay level or increase across bands, from 100% to 150%. The chart shows the last 50 rule edits and base price changes. Reopen the panel for fresh history.

Every show starts with fixed pricing. Turning the switch off restores the original base price for new holds. Free shows remain free.

| Occupancy | Default when enabled | Example for ₹500 |
| --- | ---: | ---: |
| Up to 30% | 100% | ₹500 |
| Above 30% through 60% | 110% | ₹550 |
| Above 60% through 80% | 125% | ₹625 |
| Above 80% through 95% | 140% | ₹700 |
| Above 95% | 150% | ₹750 |

Occupancy uses capacity minus available inventory in PostgreSQL. This includes seeded occupancy and excludes temporary holds. Thresholds use the exact fraction. For example, one occupied seat out of three exceeds 30%. A booking that crosses a threshold keeps its earlier price. The new rate applies to subsequent holds.

## Price protection

The server rounds the adjusted base to the nearest paise, rounding halves up. It then applies existing seat tier multipliers with the same rounding. Venue tiers can make the final ticket price higher than 150% of the original base.

- The catalog and seat map show the current base. Open seat maps refresh via the existing [seat updates](LIVE_SEATS.md).
- The client sends the displayed ticket subtotal in integer paise as `expectedSubtotalPaise` on hold creation. A mismatch returns HTTP 409 for review. Older clients may omit the field. The server calculates the fare under the event lock.
- Normal and waitlist holds store their original pricing bands until expiry. Pre-upgrade holds use the original fixed price. Coupon changes, fees and tax are handled separately by [checkout](CHECKOUT.md).
- The admin-only endpoint `/api/admin/events/{id}/pricing` supports GET and PUT. A PUT accepts the entire rule, for example `{"enabled":true,"over30":110,"over60":125,"over80":140,"over95":150}`.

## Rollout and recovery

Local Hibernate schema updates add the rule columns and history table. On managed PostgreSQL, apply [the SQL migration](sql/dynamic-pricing.sql) first. Upgrade all backend instances before enabling any rule. The existing Redis event cache stores current catalog prices. Changes invalidate the event and catalog after commit. Actual price transitions publish to `bookit.pricing.changes` keyed by event ID. Kafka delivery is best effort. History commits with the booking or configuration change in PostgreSQL.

For rollback, disable demand pricing, allow existing holds to settle or expire, then roll back the application. Retain the additive columns and history. For a local test, create ten seats at ₹500 and sell three. Hold a fourth seat, then buy a separate seat in another session. Check that new holds cost ₹550 while the original hold still quotes ₹500. Cancel the new sale and check the chart for the return to ₹500.
