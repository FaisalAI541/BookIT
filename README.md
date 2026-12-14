# BookIt

A real-time event ticketing and seat-booking platform built step by step with **Java 21**, **Spring Boot**, **PostgreSQL**, **Redis**, **Kafka**, **Docker**, and **Next.js (TypeScript)**.

---

## Tech Stack

### Currently Implemented
- **Backend:** Java 21, Spring Boot 4.2.0, Spring Web MVC, Spring Data JPA, Jakarta Validation
- **Database & Cache:** PostgreSQL 16, Redis 7
- **Infrastructure:** Docker & Docker Compose

### Planned
- **Authentication:** Spring Security + JWT
- **Caching & Concurrency:** Redis event caching and temporary seat-hold locks
- **Event Streaming:** Apache Kafka producer & consumer for async booking confirmations
- **Frontend:** Next.js, React, TypeScript

---

## Project Structure

```text
BookIt/
├── docker-compose.yml       # Local PostgreSQL & Redis containers
├── .gitignore
└── backend/                 # Spring Boot REST API
    ├── pom.xml
    ├── mvnw
    └── src/main/java/com/bookit/backend/
        ├── BookitBackendApplication.java
        ├── controller/
        │   ├── HealthController.java
        │   └── EventController.java
        ├── dto/
        │   ├── CreateEventRequest.java
        │   └── EventResponse.java
        ├── model/
        │   └── Event.java
        ├── repository/
        │   └── EventRepository.java
        └── service/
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
- `GET /api/health` → returns `{"status":"UP","service":"bookit-backend"}`

### Events
- `POST /api/events` — Create a new event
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
- `GET /api/events` — List all events
- `GET /api/events/{id}` — Get an event by ID
- `DELETE /api/events/{id}` — Delete an event by ID

---

## Roadmap
- [x] Docker Compose setup (PostgreSQL + Redis)
- [x] Spring Boot 4.2.0 backend & `/api/health`
- [x] `Event` entity, repository, DTOs, service, and CRUD controller
- [ ] User authentication (Spring Security + JWT)
- [ ] Booking flow & PostgreSQL transaction safety
- [ ] Redis caching & temporary seat locks
- [ ] Kafka booking event producer & consumer
- [ ] Next.js + React + TypeScript frontend
