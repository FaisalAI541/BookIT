# BookIt — Engineering Handoff Summary (Past, Present & Future)

> This document is a complete onboarding and handoff guide for **Codex** (or any engineer) taking over development of **BookIt** from commit `29266e9` onward.

---

## 1. Project Overview

**BookIt** is a real-time, BookMyShow-inspired event ticketing and seat-booking platform built with:

- **Backend:** Java 21, Spring Boot 4.2.0, Spring Web MVC, Spring Security + JWT (`jjwt 0.12.6`), Spring Data JPA, Spring Data Redis, Spring Kafka, Jakarta Validation, Jackson 3 (`tools.jackson.databind.ObjectMapper`)
- **Database, Cache & Streaming:** PostgreSQL 16 (`postgres:16-alpine`), Redis 7 (`redis:7-alpine`), Apache Kafka 3.9 (`apache/kafka:3.9.0`, KRaft mode)
- **Frontend:** Next.js 16.5.3 (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`), React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3
- **Local Container Runtime:** Colima 0.10.3 + Lima 2.3.1 + Docker Compose 5.8.1 (Docker Desktop was removed by the user; Colima replaces the daemon)

**Current State:** Every original roadmap milestone is implemented, verified, merged into `main`, and pushed to `origin/main` (`github.com:FaisalAI541/BookIT.git`).

---

## 2. Workflow & User Preferences

- **Branching model:** Keep all UI and feature work on one long-lived branch, `develop`. Reuse it across tasks. Never commit directly to `main`.
- **Git workflow:** The user prefers to handle Git commands. Wait for explicit instructions before pushing or merging. When approved, merge `develop` into `main` with `--no-ff`.
- **Local Java path (macOS):** Default shell `java` may not resolve automatically; use:
  ```zsh
  JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home
  ```
- **Node/npm versions:** Node `v26.15.0`, npm `11.21.3`.

---

### Current work on develop

- BookIt-managed events expose a public seat map at `GET /api/events/{id}/seats`. The UI groups seat numbers into eight-seat rows. Existing inventory without assigned numbers occupies the back of the layout.
- Holds and direct bookings accept an optional `seatNumbers` list. Selection is checked under the event lock. Confirmed seat numbers appear in booking history. Quantity-only clients receive automatic seat assignments.


- Browse by city, category, availability or saved shows. Sort results by date or price. Small screens support horizontal swiping in category rows.
- Hearts store event IDs under `bookit.savedShows` in browser local storage, shared across accounts on the same browser profile. No backend changes.
- Seat controls enforce whole numbers and show the price calculation. The existing hold and booking APIs remain unchanged.
- Production build and Chrome smoke checks passed with sample API responses. Verify live hold, checkout and cancellation with PostgreSQL, Redis and Kafka before release.
- Catalog filters live in the URL. Search, city, category, availability, saved-only mode and sort order survive refresh and return navigation from event details. Chrome verified both return paths against sample events.
- Next UI priorities include unique event posters and booking confirmation feedback.

## 3. Past — Development History (Chronological)

| Commit | Summary | Key Details |
| --- | --- | --- |
| `deb1002` | Initial BookIt setup | Docker Compose (PostgreSQL + Redis), Spring Boot 4.2.0 backend, `/api/health`, `Event` CRUD API. |
| `20e26e4` | Add project README | Initial setup documentation and roadmap. |
| `79002ff` | Spring Security + JWT auth | `User`, `Role` (`USER`, `ADMIN`), `AuthController`, `JwtService`, `JwtAuthenticationFilter`, role-based protection on `POST`/`DELETE /api/events`. |
| `84fc9bd` | Transactional booking flow & auth docs | `Booking`, `BookingStatus`, pessimistic row locking (`SELECT ... FOR UPDATE`), consistent lock order (`Event` → `Booking`), idempotent cancel, `BookingIntegrationTest`, `docs/AUTH_README.md`. |
| `1861252` | Redis caching & atomic seat holds | `spring-boot-starter-data-redis`, `EventCache` (`RedisEventCache` + `InMemoryEventCache`), `SeatHoldStore` (`RedisSeatHoldStore` Lua scripts + `InMemorySeatHoldStore`), `/api/holds`, optional `holdId` checkout in `POST /api/bookings`, after-commit cache eviction, hold rollback restore, unit & integration tests. |
| `478c1a4` | Kafka booking event producer & consumer | `apache/kafka:3.9.0` in `docker-compose.yml`, `spring-boot-starter-kafka`, `BookingEventMessage`, `KafkaBookingEventPublisher` (keyed by `bookingId`), `InMemoryBookingEventPublisher`, `BookingEventConsumer`, `BookingNotificationService` (bounded LRU dedup), post-commit publishing in `BookingService`. |
| `326b534` / `8b5664b` | Configure CORS (`feat/cors-config`) | Added `CorsConfigurationSource` in `SecurityConfig` allowing `CORS_ALLOWED_ORIGINS` (default `http://localhost:3000`) on `/api/**`, plus preflight test in `EventSecurityIntegrationTest`. |
| `5c32e56` / `facf8e5` | Next.js frontend (`feat/frontend-setup`) | Scaffolded `frontend/`, built typed API client, `AuthProvider` (JWT + `/api/auth/me`), `Navbar`, event catalog, `/events/[id]` checkout with live seat-hold countdown, `/bookings`, `/admin`, `/login`, `/register`. Fixed Next.js 16 `cacheComponents` `<Suspense>` requirement and ESLint React 19 `set-state-in-effect` errors. |
| `4d231c8` / `7821b6d` | BookMyShow-style catalog (`feat/bookmyshow-catalog`) | Added backwards-compatible `category` column/field on `Event` (`DEFAULT 'OTHER'`), `DataSeeder` (12 initial shows across 5 categories), category filter pills, city filter, grouped category rows, and `useSyncExternalStore` hydration fix in `Navbar.tsx`. |
| `35a4c8b` / `29266e9` | Poster images & streamlined layout (`feat/show-posters-and-layout`) | Generated 6 local 2:3 vertical poster photos in `frontend/public/images/`, expanded `DataSeeder` from 12 → **22 shows**, redesigned `EventCard` into compact 5-column BookMyShow-style poster cards, and made the spotlight hero banner slimmer. |

### Notable Issues Already Solved
1. **Docker daemon replacement:** Docker Desktop was uninstalled; installed `colima` + `docker-compose` via Homebrew, added `/opt/homebrew/lib/docker/cli-plugins` to `cliPluginsExtraDirs` in `~/.docker/config.json`, and removed the stale `"credsStore": "desktop"` entry.
2. **React 19 / Next.js 16 hydration mismatch:** `<Navbar />` sits inside `<Suspense>` while `AuthProvider` sits outside it, so the client could hydrate `<a href="/login">` before the skeleton. Fixed by placing `useSyncExternalStore(emptySubscribe, () => true, () => false)` directly inside `Navbar.tsx` (as well as `AuthProvider.tsx`).
3. **Spring Boot 4.2.0 specifics:**
   - Uses **Jackson 3** (`tools.jackson.databind.ObjectMapper`), not `com.fasterxml.jackson`.
   - Redis/Kafka auto-configuration packages are `org.springframework.boot.data.redis.autoconfigure.*` and `org.springframework.boot.kafka.autoconfigure.*` (excluded in `backend/src/test/resources/application.properties`).
4. **Live smoke test verified:** Tested end-to-end against real PostgreSQL, Redis, and Kafka (event cache hit, Lua hold ZSET/HASH keys, 409 conflict blocking direct booking of held seats, hold consumption + cache eviction, cancellation, ordered Kafka publish & consume on partition `0`). Test data was cleaned up afterward.

---

## 4. Present — Architecture & Complete Reference

### Repository Layout

```text
BookIt/
├── docker-compose.yml            # postgres:16-alpine, redis:7-alpine, apache/kafka:3.9.0
├── README.md                     # User-facing setup guide & roadmap
├── summary.md                    # This handoff document
├── docs/
│   └── AUTH_README.md            # Spring Security + JWT walkthrough
├── backend/
│   ├── pom.xml                   # Spring Boot 4.2.0, Java 21
│   ├── mvnw
│   └── src/
│       ├── main/java/com/bookit/backend/
│       │   ├── BookitBackendApplication.java
│       │   ├── cache/            # EventCache, RedisEventCache, InMemoryEventCache, CacheInvalidation
│       │   ├── config/           # AppConfig, DataSeeder, KafkaProperties, KafkaTopicConfig, RedisProperties, SecurityConfig
│       │   ├── controller/       # AuthController, BookingController, EventController, HealthController, SeatHoldController
│       │   ├── dto/              # Auth/User/Event/SeatHold/Booking request & response records
│       │   ├── hold/             # SeatHoldStore, RedisSeatHoldStore (Lua), InMemorySeatHoldStore, SeatHoldRecord
│       │   ├── messaging/        # BookingEventMessage, BookingEventType, Publisher (Kafka + InMemory), Consumer, BookingNotificationService
│       │   ├── model/            # User, Role, Event, Booking, BookingStatus
│       │   ├── repository/       # UserRepository, EventRepository (FOR UPDATE), BookingRepository (FOR UPDATE)
│       │   ├── security/         # JwtService, JwtAuthenticationFilter, CustomUserDetailsService
│       │   └── service/          # AuthService, EventService, SeatHoldService, BookingService
│       ├── main/resources/application.properties
│       └── test/                 # 27 JUnit tests (H2, app.redis.enabled=false, app.kafka.enabled=false, app.seed.enabled=false)
└── frontend/
    ├── .env.local.example        # Un-ignored via !.env.local.example in frontend/.gitignore
    ├── next.config.ts            # cacheComponents: true, partialPrefetching: true
    ├── public/images/            # 6 generated 2:3 JPEG poster assets
    └── src/
        ├── app/
        │   ├── layout.tsx        # AuthProvider + Suspense-wrapped Navbar + footer
        │   ├── globals.css       # Tailwind v4
        │   ├── page.tsx          # BookMyShow-style spotlight hero, filters, 5-col grouped poster grids
        │   ├── events/[id]/page.tsx
        │   ├── bookings/page.tsx
        │   ├── admin/page.tsx
        │   ├── login/page.tsx
        │   └── register/page.tsx
        ├── components/           # AuthProvider, Navbar, EventCard, EventDetailClient, LoginForm
        └── lib/                  # types.ts, api.ts, categories.ts, format.ts
```

### Runtime Services & Ports

| Service | Address | Notes |
| --- | --- | --- |
| Colima VM | local | Started with `colima start --cpu 2 --memory 4` |
| PostgreSQL 16 | `localhost:5432` | DB `bookit`, user `bookit_user`, pass `bookit_password` |
| Redis 7 | `localhost:6379` | Event cache + atomic Lua seat holds |
| Kafka 3.9 (KRaft) | `localhost:9092` | Topic `bookit.booking.events` (3 partitions, RF 1) |
| Spring Boot API | `http://localhost:8080` | Currently running with 22 seeded shows |
| Next.js Dev Server | `http://localhost:3000` | User-managed `npm run dev` in `frontend/` |

### REST API Endpoints

| Method | Path | Auth | Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{"status":"UP","service":"bookit-backend"}` |
| `POST` | `/api/auth/register` | Public | Creates `USER` account, returns JWT (`AuthResponse.accessToken`) |
| `POST` | `/api/auth/login` | Public | Authenticates user, returns JWT |
| `GET` | `/api/auth/me` | Authenticated | Returns current `UserResponse` |
| `GET` | `/api/events` | Public | Cached list; subtracts active Redis holds from `availableSeats` |
| `GET` | `/api/events/{id}` | Public | Cached event detail; subtracts active Redis holds from `availableSeats` |
| `POST` | `/api/events` | `ADMIN` | Creates event (optional `category`), evicts cache after commit |
| `DELETE` | `/api/events/{id}` | `ADMIN` | Deletes event, evicts cache after commit |
| `POST` | `/api/holds` | Authenticated | Locks `Event` row, atomically creates Redis hold via Lua script (`409` if insufficient unheld seats) |
| `GET` | `/api/holds/{holdId}` | Owner or `ADMIN` | Returns active hold metadata |
| `DELETE` | `/api/holds/{holdId}` | Owner or `ADMIN` | Releases hold early (`204 No Content`) |
| `POST` | `/api/bookings` | Authenticated | Books seats with `FOR UPDATE` lock; accepts optional `holdId` (validates owner/event/seats, consumes hold under lock, restores hold on rollback). Direct booking cannot steal held seats. Publishes `BOOKING_CREATED` after commit. |
| `GET` | `/api/bookings/me` | Authenticated | Lists caller's bookings |
| `GET` | `/api/bookings/{id}` | Owner or `ADMIN` | Returns booking details |
| `POST` | `/api/bookings/{id}/cancel` | Owner or `ADMIN` | Idempotently cancels booking, restores `availableSeats`, evicts cache, publishes `BOOKING_CANCELLED` once after commit |

### Key Design Mechanics

1. **Redis Event Cache (`RedisEventCache`):**
   - Keys: `bookit:events:all` and `bookit:events:{id}` (TTL: `app.redis.event-cache-ttl`, default `5m`).
   - Cache stores **DB snapshots** only; `EventService` subtracts `seatHoldStore.getActiveHeldSeats(id)` on read so expiring holds immediately free displayed seats without cache invalidation.
   - `evictAll()` uses non-blocking `SCAN`.
   - Cache failures degrade gracefully (warn + fallback to PostgreSQL).

2. **Redis Temporary Seat Holds (`RedisSeatHoldStore`):**
   - Keys per hold/event:
     - `bookit:hold:{holdId}` — JSON `SeatHoldRecord` with `PX` TTL
     - `bookit:event:holds:{eventId}` — ZSET (`member=holdId`, `score=expireAtEpochMs`)
     - `bookit:event:hold-seats:{eventId}` — HASH (`field=holdId`, `value=seats`)
   - Lua scripts atomically prune expired ZSET/HASH members before summing held seats — **zero counter drift** even when holds expire via TTL.
   - Redis outages fail fast with `503 Service Unavailable` (never silently allow overbooking).

3. **PostgreSQL Locking & Kafka Ordering:**
   - Always lock **`Event` before `Booking`** (`findByIdForUpdate`) to prevent deadlocks.
   - `BookingEventMessage` is constructed **inside** the transaction (preventing `LazyInitializationException`) and published **after commit** (`TransactionSynchronization.afterCommit` / `afterCompletion`).
   - Kafka messages are keyed by `bookingId` so `BOOKING_CREATED` → `BOOKING_CANCELLED` stay ordered in the same partition.
   - `BookingNotificationService` deduplicates by `messageId` using a synchronized LRU set capped at 10,000 entries.

4. **Seeded Sample Catalog (`DataSeeder`):**
   - Idempotent (`existsByTitle`), disabled in tests (`app.seed.enabled=false`).
   - Seeds **22 shows** across 4 Indian cities (Bengaluru, Mumbai, Delhi, Hyderabad):
     - `CONCERT` (5), `COMEDY` (5), `SPORTS` (4), `THEATRE` (4), `TECH` (4).
   - No admin user is seeded by default; promote a registered user via SQL when testing `/admin`:
     ```sql
     UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com';
     ```

5. **Environment Variables (with defaults):**
   - **Backend:** `JWT_SECRET`, `JWT_EXPIRATION_MS=86400000`, `REDIS_HOST=localhost`, `REDIS_PORT=6379`, `REDIS_ENABLED=true`, `EVENT_CACHE_TTL=5m`, `SEAT_HOLD_TTL=5m`, `KAFKA_BOOTSTRAP_SERVERS=localhost:9092`, `KAFKA_ENABLED=true`, `KAFKA_BOOKING_EVENTS_TOPIC=bookit.booking.events`, `KAFKA_CONSUMER_GROUP_ID=bookit-notifications`, `CORS_ALLOWED_ORIGINS=http://localhost:3000`, `APP_SEED_ENABLED=true`.
   - **Frontend:** `NEXT_PUBLIC_API_URL=http://localhost:8080`.

### Poster Assets Mapping (`frontend/public/images/`)
- `concert-arena.jpg` — stadium concerts (default for `CONCERT`)
- `concert-indie.jpg` — acoustic/indie concerts (matched by title keywords `prateek`, `anuv`, `acoustic`)
- `comedy-standup.jpg` — `COMEDY`
- `sports-cricket.jpg` — `SPORTS`
- `theatre-musical.jpg` — `THEATRE`
- `tech-summit.jpg` — `TECH`

The catalog, spotlight and detail header use `next/image` with responsive sizing. Cards crop the original 2:3 posters to 4:5.

### Verification Status (Previous main baseline)
- **Backend tests:** `JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-21.jdk/Contents/Home backend/mvnw -f backend/pom.xml -o test` → **27 run, 0 failures, 0 errors**.
- **Frontend lint:** `npm --prefix frontend run lint` → **0 errors, 0 warnings**.
- **Frontend types & build:** `tsc -p frontend/tsconfig.json --noEmit` → **0 errors**; `npm --prefix frontend run build` → passed (all 9 routes compiled & prerendered). *(Re-run `npm run build` after any `frontend/` edit, since `frontend/` was updated after the initial build check.)*
- **Live API check:** `GET http://localhost:8080/api/events` → `TOTAL: 22` (`CONCERT: 5`, `COMEDY: 5`, `SPORTS: 4`, `THEATRE: 4`, `TECH: 4`).

---

## 5. Future — Recommended Next Steps

Prioritized ideas for Codex to tackle next on `develop`:

### High Value / Product Features
1. **Venue-specific seating:** Extend the numbered seat map with custom venue layouts and pricing tiers.
2. **Event Editing & Server-Side Pagination/Filtering:** Add `PUT /api/events/{id}` (`ADMIN`) and query params (`?category=&city=&q=&page=&size=`) on `GET /api/events`, updating `/admin` to support editing.
3. **Unique Posters & Image Upload:** Add `imageUrl` on `Event`, support uploading/linking custom posters, and optimize images in `frontend/public/images/` (convert to smaller WebP files).
4. **Horizontal Carousels & Polish:** Add arrow controls to scrollable rows, skeleton shimmer improvements, and toast notifications instead of inline banners.
5. **Booking Confirmation & Payment Sandbox:** Integrate a mock/Stripe test-mode checkout step between seat hold (`POST /api/holds`) and booking confirmation (`POST /api/bookings`).

### Backend Reliability & Production Readiness
6. **Global Error Handling:** Add `@RestControllerAdvice` for consistent JSON error bodies across Jakarta `@Valid` field errors, `ResponseStatusException`, malformed JSON, and conflicts.
7. **Database Migrations (Flyway):** Replace `spring.jpa.hibernate.ddl-auto=update` with versioned Flyway SQL migrations (keeping H2 tests compatible).
8. **Persistent Notifications / Email:** Replace log-only output in `BookingNotificationService` with a `notifications` table (and optional Mailhog/SMTP sender) plus a dead-letter topic (DLT) for poisoned Kafka messages.
9. **Observability & API Docs:** Add Spring Boot Actuator (`/actuator/health`, metrics) and Springdoc OpenAPI/Swagger UI.
10. **Security Hardening:** Move JWT from `localStorage` to `HttpOnly; Secure; SameSite` cookies (or short-lived access + refresh tokens), add rate limiting on `/api/auth/**` and `/api/holds`, and enforce `JWT_SECRET` required outside `dev` profile.

### Testing, Packaging & CI/CD
11. **Live Container Integration Tests:** Add Testcontainers tests (PostgreSQL, Redis, Kafka) to verify real Lua scripts and Kafka listener delivery in CI (currently unit/mock + manual smoke tested).
12. **Frontend E2E Tests:** Add Playwright tests covering login → browse/filter → hold seats → confirm booking → cancel booking → admin create/delete.
13. **Containerize & Automate:** Add `backend/Dockerfile`, `frontend/Dockerfile`, full-stack `docker-compose.yml` profile, and a GitHub Actions CI workflow running `./mvnw test`, `npm run lint`, `tsc --noEmit`, and `npm run build`.
14. **Documentation Check:** Update `README.md` to reflect the 22 seeded shows, event `category` field, `APP_SEED_ENABLED`, poster images, and Colima tip for macOS contributors.
