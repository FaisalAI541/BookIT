# BookIt

A real-time event ticketing and seat-booking platform built step by step with **Java 21**, **Spring Boot**, **PostgreSQL**, **Redis**, **Kafka**, **Docker**, and **Next.js (TypeScript)**.

---

## Tech Stack

### Currently Implemented
- **Backend:** Java 21, Spring Boot 4.2.0, Spring Web MVC, Spring Security + JWT (`jjwt`), Spring Data JPA, Spring Data Redis, Spring Kafka, Jakarta Validation
- **Database, Cache & Streaming:** PostgreSQL 16, Redis 7 (event caching & atomic temporary seat holds), Apache Kafka 3.9 (KRaft mode, async booking event producer & consumer)
- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4
- **Infrastructure:** Docker & Docker Compose

---

## Project Structure

```text
BookIt/
├── docker-compose.yml       # Local PostgreSQL, Redis & Kafka containers
├── docs/
│   └── AUTH_README.md       # Detailed Spring Security + JWT walkthrough
├── frontend/                # Next.js + React + TypeScript + Tailwind CSS UI
│   ├── .env.local.example
│   └── src/
│       ├── app/
│       │   ├── admin/page.tsx
│       │   ├── bookings/page.tsx
│       │   ├── events/[id]/page.tsx
│       │   ├── login/page.tsx
│       │   ├── register/page.tsx
│       │   ├── globals.css
│       │   ├── layout.tsx
│       │   └── page.tsx
│       ├── components/
│       │   ├── AuthProvider.tsx
│       │   ├── EventCard.tsx
│       │   ├── EventDetailClient.tsx
│       │   ├── LoginForm.tsx
│       │   └── Navbar.tsx
│       └── lib/
│           ├── api.ts
│           ├── format.ts
│           └── types.ts
├── .gitignore
└── backend/                 # Spring Boot REST API
    ├── pom.xml
    ├── mvnw
    └── src/main/java/com/bookit/backend/
        ├── BookitBackendApplication.java
        ├── cache/
        │   ├── CacheInvalidation.java
        │   ├── EventCache.java
        │   ├── InMemoryEventCache.java
        │   └── RedisEventCache.java
        ├── config/
        │   ├── AppConfig.java
        │   ├── KafkaProperties.java
        │   ├── KafkaTopicConfig.java
        │   ├── RedisProperties.java
        │   └── SecurityConfig.java
        ├── controller/
        │   ├── AuthController.java
        │   ├── BookingController.java
        │   ├── EventController.java
        │   ├── HealthController.java
        │   └── SeatHoldController.java
        ├── dto/
        │   ├── AuthResponse.java
        │   ├── BookingResponse.java
        │   ├── CreateBookingRequest.java
        │   ├── CreateEventRequest.java
        │   ├── CreateSeatHoldRequest.java
        │   ├── EventResponse.java
        │   ├── LoginRequest.java
        │   ├── RegisterRequest.java
        │   ├── SeatHoldResponse.java
        │   └── UserResponse.java
        ├── hold/
        │   ├── InMemorySeatHoldStore.java
        │   ├── RedisSeatHoldStore.java
        │   ├── SeatHoldRecord.java
        │   └── SeatHoldStore.java
        ├── messaging/
        │   ├── BookingEventConsumer.java
        │   ├── BookingEventMessage.java
        │   ├── BookingEventPublisher.java
        │   ├── BookingEventType.java
        │   ├── BookingNotificationService.java
        │   ├── InMemoryBookingEventPublisher.java
        │   └── KafkaBookingEventPublisher.java
        ├── model/
        │   ├── Booking.java
        │   ├── BookingStatus.java
        │   ├── Event.java
        │   ├── Role.java
        │   └── User.java
        ├── repository/
        │   ├── BookingRepository.java
        │   ├── EventRepository.java
        │   └── UserRepository.java
        ├── security/
        │   ├── CustomUserDetailsService.java
        │   ├── JwtAuthenticationFilter.java
        │   └── JwtService.java
        └── service/
            ├── AuthService.java
            ├── BookingService.java
            ├── EventService.java
            └── SeatHoldService.java
```

---

## Prerequisites

- **Java 21** (JDK 21)
- **Docker** & **Docker Compose**

---

## Getting Started

### 1. Start PostgreSQL, Redis & Kafka
From the repository root:

```zsh
docker compose up -d
docker compose ps
```

### 2. Run the Spring Boot Backend
From `backend/`:

```zsh
cd backend
./mvnw spring-boot:run
```

The API starts on `http://localhost:8080`.

### 3. Run the Next.js Frontend
From `frontend/`:

```zsh
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

The web app starts on `http://localhost:3000`.

---

## API Endpoints

### Health Check
- `GET /api/health` → returns `{"status":"UP","service":"bookit-backend"}` (public)

### Authentication
> See [docs/AUTH_README.md](docs/AUTH_README.md) for a detailed explanation of the Spring Security + JWT architecture, token lifecycle, and code walkthrough.

- `POST /api/auth/register` — Register a new user (`USER` role) and receive a JWT (public)
  ```json
  {
    "name": "Alice Doe",
    "email": "alice@example.com",
    "password": "Password123!"
  }
  ```
- `POST /api/auth/login` — Authenticate and receive a JWT (public)
  ```json
  {
    "email": "alice@example.com",
    "password": "Password123!"
  }
  ```
- `GET /api/auth/me` — Get current authenticated user profile (requires `Authorization: Bearer <token>`)

### Events
- `POST /api/events` — Create a new event (requires `ADMIN` role)
  ```json
  {
    "title": "Spring Boot Live",
    "description": "Hands-on backend workshop",
    "venue": "Bengaluru Tech Hub",
    "eventDate": "2027-01-15T19:00:00",
    "totalSeats": 100,
    "price": 499.00
  }
  ```
- `GET /api/events` — List all events (public)
- `GET /api/events/{id}` — Get an event by ID (public)
- `DELETE /api/events/{id}` — Delete an event by ID (requires `ADMIN` role)

> **Environment Variables:** Set `JWT_SECRET` (minimum 32 bytes) and optionally `JWT_EXPIRATION_MS` (default `86400000` ms) outside local development. Redis settings default to `REDIS_HOST=localhost`, `REDIS_PORT=6379`, `REDIS_ENABLED=true`, `EVENT_CACHE_TTL=5m`, and `SEAT_HOLD_TTL=5m`. Kafka settings default to `KAFKA_BOOTSTRAP_SERVERS=localhost:9092`, `KAFKA_ENABLED=true`, `KAFKA_BOOKING_EVENTS_TOPIC=bookit.booking.events`, and `KAFKA_CONSUMER_GROUP_ID=bookit-notifications`. CORS defaults to `CORS_ALLOWED_ORIGINS=http://localhost:3000` (comma-separated).

### Live seat availability

Open the same event in two browser sessions to see holds, bookings, releases and cancellations update automatically. The frontend uses STOMP over WebSocket, with Redis Pub/Sub between servers. See [live seat setup and testing](docs/LIVE_SEATS.md).

### Seat Holds (Authenticated)
- `POST /api/holds` — Temporarily hold seats in Redis using an atomic Lua script (`409 Conflict` if insufficient unheld seats or past event)
  ```json
  {
    "eventId": 1,
    "seats": 2
  }
  ```
- `GET /api/holds/{holdId}` — Inspect an active seat hold (hold owner or `ADMIN`)
- `DELETE /api/holds/{holdId}` — Release an active seat hold early (hold owner or `ADMIN`)

### Bookings (Authenticated)
- Confirm a hold through [test checkout](docs/CHECKOUT.md). The legacy direct `POST /api/bookings` endpoint is disabled by default.
- `GET /api/bookings/me` — List bookings for the current authenticated user
- `GET /api/bookings/{id}` — Get a booking by ID (booking owner or `ADMIN`)
- `POST /api/bookings/{id}/cancel` — Cancel a booking and restore `availableSeats` idempotently before check-in (booking owner or `ADMIN`)

---

## Admin analytics

Open **Admin → View sales analytics** at `/admin/analytics` with an ADMIN account. Use the date presets or select up to 366 days. Switch the chart between revenue and ticket sales, grouped by day, Monday-based week or calendar month. Press **Refresh** to update the report.

- **Current waitlist demand** ranks up to 10 upcoming shows by buyers still waiting for an offer. Ties favor earlier shows. Refresh updates this snapshot independently of the sales date range. The admin-only endpoint `GET /api/admin/analytics/waitlist` returns show details and counts without buyer or hold identifiers.
- Revenue sums confirmed checkout totals including fees and tax, after discounts. It excludes cancelled bookings, full refunds, partial refunds and payments awaiting review. Partial refunds have no stored refunded amount. This is a test sales report, not a settlement ledger.
- Booking counts, sales and attendance use the original booking date and current booking status. A cancellation changes the original day's figures. A group check-in counts every guest.
- The top ten shows rank by confirmed tickets sold in the selected period. Occupancy uses all confirmed bookings divided by capacity, excluding temporary holds and seeded occupancy.
- Payment outcomes use the original checkout date and latest recorded outcome per paid order. Free orders, drafts and pending payments are excluded. A successful retry replaces a previous failure.
- `GET /api/admin/analytics?days=30` accepts a rolling period or inclusive `from` and `to` dates in YYYY-MM-DD format. Dates use the server time zone returned in `zone`. Revenue is in integer paise. Empty dates are filled in by the chart.

## Demo entry and attendance

Open **My Bookings → Show entry QR** or download a ticket PDF from checkout. Staff can open [the scanner](http://localhost:3000/entry). Admins can select **Check in guests** next to a show in the admin dashboard. See the [entry guide](docs/ENTRY.md) for permissions, database setup and admission rules.

## Roadmap
- [x] Docker Compose setup (PostgreSQL + Redis)
- [x] Spring Boot 4.2.0 backend & `/api/health`
- [x] `Event` entity, repository, DTOs, service, and CRUD controller
- [x] User authentication (Spring Security + JWT)
- [x] Booking flow & PostgreSQL transaction safety
- [x] Redis caching & temporary seat locks
- [x] Kafka booking event producer & consumer
- [x] [Booking emails](docs/EMAIL.md) with payment receipts, single-use QR tickets, cancellation notices and automatic retries
- [x] Next.js + React + TypeScript frontend
- [x] [Whole-booking ticket transfers](docs/TRANSFERS.md) with expiring invitations, QR replacement and optional email
- [x] Single-use QR passes, staff check-in and attendance counts
- [x] [Sold-out show waitlist](docs/WAITLIST.md) with FIFO offers, email alerts and timed checkout
- [x] [Personalized recommendations](docs/RECOMMENDATIONS.md), weekly ticket trends and similar shows
- [x] [Demand pricing](docs/PRICING.md) with per-show rules, price history and protected seat holds
- [x] [Buyer price history](docs/PRICING.md#buyer-price-history) with trend, recent low, average and suggested alert target
- [x] [Price alerts](docs/PRICE_ALERTS.md) with a live notification bell, personal dashboard and optional email
