# Event recommendations

The unfiltered homepage shows up to five picks. Guests and new accounts see shows ranked by confirmed tickets booked in the last seven days, with soonest shows filling gaps. **See trending** switches from personal picks to sales ranking when sales exist. Event and movie pages show similar events. Discovery failures leave the normal catalog and checkout usable.

## How picks are ranked

- Exclude events that have started or have no available seats after temporary holds. For signed-in buyers, also exclude confirmed bookings. Group movie screenings by title and release key and preserve the catalog bookmark.
- Use the ten most recently booked distinct confirmed releases and up to ten recently viewed events. Each release contributes once. A booking carries three times the weight of a view.
- A category match earns five points and a city match earns three. If either matches, a base price within 25% of the reference price earns one extra point. Similar shows use only the current event as the reference.
- Break ties by recent ticket sales, earliest showtime, then event ID. Seats can change after the response. Checkout validates availability again.

## API and data handling

| Request | Purpose |
| --- | --- |
| GET /api/recommendations | Optional bearer token for account-specific picks |
| GET /api/recommendations?trendingOnly=true | Rank by recent confirmed sales |
| GET /api/recommendations?similarTo=42 | Exclude the source release and find related shows |
| POST /api/recommendations/views/42 | Record a signed-in view using the authenticated account |

After 1.5 seconds on a signed-in detail page, the browser sends a view if the tab is visible. Guest views are skipped. The Kafka topic `bookit.discovery.views` carries the account ID, event ID and timestamp. New topics request seven-day retention. Restrict broker and Redis access to trusted services. Publishing is best effort, so a new view may take time to appear or be lost during an outage.

Redis stores the ten most recent event IDs per account in a sorted set. Reads ignore entries older than seven days and the key expires after seven days of inactivity. A separate two-minute cache holds aggregate sales counts. Personalized responses are computed per request. With Kafka disabled the backend records views directly. With Redis disabled, recent views are local to one process and limited to 1,000 accounts.

No SQL migration is required. For a local check, start the regular BookIt stack, open an event while signed in, wait two seconds, then return to the unfiltered homepage. Run `./mvnw test` in backend for ranking and authenticated API tests. Rolling back the feature leaves expiring cache keys and the Kafka topic.
