# BookIt

A real-time event ticketing and seat-booking platform built step by step with **Java 21**, **Spring Boot**, **PostgreSQL**, **Redis**, **Kafka**, **Docker**, and **Next.js (TypeScript)**.

---

## Tech Stack

### Currently Implemented
- **Backend:** Java 21, Spring Boot 4.2.0, Spring Web MVC, Spring Security + JWT (`jjwt`), Spring Data JPA, Jakarta Validation
- **Database & Cache:** PostgreSQL 16, Redis 7
- **Infrastructure:** Docker & Docker Compose

### Planned
- **Caching & Concurrency:** Redis event caching and temporary seat-hold locks
- **Event Streaming:** Apache Kafka producer & consumer for async booking confirmations
- **Frontend:** Next.js, React, TypeScript

---

## Project Structure

```text
BookIt/
├── docker-compose.yml       # Local PostgreSQL & Redis containers
├── docs/
│   └── AUTH_README.md       # Detailed Spring Security + JWT walkthrough
├── .gitignore
└── backend/                 # Spring Boot REST API
    ├── pom.xml
    ├── mvnw
    └── src/main/java/com/bookit/backend/
        ├── BookitBackendApplication.java
        ├── config/
        │   └── SecurityConfig.java
        ├── controller/
        │   ├── AuthController.java
        │   ├── BookingController.java
        │   ├── HealthController.java
        │   └── EventController.java
        ├── dto/
        │   ├── AuthResponse.java
        │   ├── BookingResponse.java
        │   ├── CreateBookingRequest.java
        │   ├── CreateEventRequest.java
        │   ├── EventResponse.java
        │   ├── LoginRequest.java
        │   ├── RegisterRequest.java
        │   └── UserResponse.java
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
            └── EventService.java
```

---

## Prerequisites

- **Java 21** (JDK 21)
- **Docker** & **Docker Compose**

---

## Getting Started

### 1. Start PostgreSQL & Redis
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

> **Environment Variables:** Set `JWT_SECRET` (minimum 32 bytes) and optionally `JWT_EXPIRATION_MS` (default `86400000` ms) outside local development.

### Bookings (Authenticated)
- `POST /api/bookings` — Book seats for an event using a pessimistic row lock (`409 Conflict` if insufficient seats or past event)
  ```json
  {
    "eventId": 1,
    "seats": 2
  }
  ```
- `GET /api/bookings/me` — List bookings for the current authenticated user
- `GET /api/bookings/{id}` — Get a booking by ID (booking owner or `ADMIN`)
- `POST /api/bookings/{id}/cancel` — Cancel a booking and restore `availableSeats` idempotently (booking owner or `ADMIN`)

---

## Roadmap
- [x] Docker Compose setup (PostgreSQL + Redis)
- [x] Spring Boot 4.2.0 backend & `/api/health`
- [x] `Event` entity, repository, DTOs, service, and CRUD controller
- [x] User authentication (Spring Security + JWT)
- [x] Booking flow & PostgreSQL transaction safety
- [ ] Redis caching & temporary seat locks
- [ ] Kafka booking event producer & consumer
- [ ] Next.js + React + TypeScript frontend
