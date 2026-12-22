# BookIt Authentication & Security Guide

This document explains the Spring Security + JWT authentication system implemented in commit `79002ff` (`Add Spring Security JWT authentication and role-based event protection`).

---

## 1. Core Concepts

### Why Stateless JWT Authentication?
Traditional server-side session authentication stores a session ID in memory or Redis and looks it up on every request via a cookie. In a REST API that will scale across services and serve a Next.js frontend, BookIt uses **stateless JWT (JSON Web Token)** authentication:

1. **Register / Login:** The client sends credentials to `/api/auth/register` or `/api/auth/login`.
2. **Token Issuance:** The backend verifies credentials and returns a signed **HMAC-SHA256 (HS256)** JWT.
3. **Stateless Requests:** On subsequent calls, the client sends `Authorization: Bearer <token>`. No HTTP session is created (`SessionCreationPolicy.STATELESS`).
4. **Filter Verification:** On every request, `JwtAuthenticationFilter` validates the token signature and expiration, loads the user, and populates Spring Security's `SecurityContextHolder` for the duration of that single request.

### Anatomy of BookIt's JWT
A JWT has three Base64URL-encoded parts separated by dots: `header.payload.signature`.

In `JwtService.generateToken(User)`, the payload contains:
- `sub` (Subject): `user.getEmail()` (normalized lowercase)
- `userId`: `user.getId()`
- `role`: `user.getRole().name()` (`"USER"`, `"STAFF"` or `"ADMIN"`)
- `iat` (Issued At): timestamp when created
- `exp` (Expiration): `now + app.jwt.expiration-ms` (default 24 hours / `86400000` ms)

The signature is computed with `Keys.hmacShaKeyFor(keyBytes)` (HS256), requiring `app.jwt.secret` to be **at least 32 bytes**. Because the server verifies this signature with its secret key, clients cannot tamper with `role` or `sub` without invalidating the signature.

### Password Hashing with BCrypt
Passwords are never stored in plaintext. `SecurityConfig` exposes a `BCryptPasswordEncoder` bean:
- During registration, `passwordEncoder.encode(rawPassword)` generates a salted BCrypt hash.
- During login, `AuthenticationManager` delegates to `DaoAuthenticationProvider`, which hashes the incoming password using the stored salt and compares them in constant time.

### Role-Based Access Control (RBAC)
BookIt defines three roles in `Role`: `USER`, `STAFF` and `ADMIN`.
- Spring Security's `.hasRole("ADMIN")` checks for a `GrantedAuthority` prefixed with `ROLE_`, i.e., `ROLE_ADMIN`.
- `User` implements Spring Security's `UserDetails` and returns `List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))`.
- Public registration (`POST /api/auth/register`) always assigns `Role.USER`—never trusting a role field from the request body.

---

## 2. Architecture & Request Lifecycle

### Login / Register Flow
```text
Client
  │ POST /api/auth/register or /api/auth/login
  ▼
AuthController (@Valid DTO)
  │
  ▼
AuthService
  ├─ register(): normalize email -> check duplicate (409) -> BCrypt hash -> save User (Role.USER)
  └─ login():    normalize email -> AuthenticationManager.authenticate() -> catch AuthenticationException (401)
  │
  ▼
JwtService.generateToken(user)
  │
  ▼
AuthResponse(accessToken, "Bearer", expiresInMs, UserResponse)
```

### Protected Request Flow (e.g. `GET /api/auth/me` or `POST /api/events`)
```text
Client (Authorization: Bearer <jwt>)
  │
  ▼
Spring Security FilterChain
  ├─ JwtAuthenticationFilter (OncePerRequestFilter)
  │     1. Read Authorization header; skip if missing or not "Bearer ..."
  │     2. Extract email via JwtService.extractEmail(token) (verifies HS256 signature)
  │     3. Load UserDetails via CustomUserDetailsService.loadUserByUsername(email)
  │     4. Validate token (email match + not expired) via JwtService.isTokenValid(...)
  │     5. Set UsernamePasswordAuthenticationToken in SecurityContextHolder
  │     6. On JwtException / IllegalArgumentException / UsernameNotFoundException -> clearContext()
  │
  ├─ AuthorizationFilter (rules in SecurityConfig)
  │     - Public:  /api/health, /api/auth/register, /api/auth/login, GET /api/events, GET /api/events/*
  │     - STAFF or ADMIN: /api/entry/**
  │     - ADMIN:   POST /api/events, DELETE /api/events/**
  │     - Auth'd:  any other request (e.g. GET /api/auth/me, /api/bookings/**)
  │
  └─ Exception Handling (if rejected)
        - Unauthenticated -> AuthenticationEntryPoint -> JSON 401
        - Missing role    -> AccessDeniedHandler      -> JSON 403
```

---

## 3. File-by-File Code Walkthrough

### Dependencies (`backend/pom.xml`)
Added:
- `spring-boot-starter-security` & `spring-boot-starter-security-test`
- `io.jsonwebtoken:jjwt-api`, `jjwt-impl`, `jjwt-jackson` (`0.12.6`) for creating and verifying JWTs.

### Domain & Persistence
- **`model/Role.java`**: Enum with `USER`, `STAFF` and `ADMIN`.
- **`model/User.java`**: JPA entity mapped to table `users` (`id`, `name`, unique `email`, `password`, `role` stored as `STRING`, `createdAt` set in `@PrePersist`). Implements `UserDetails` so Spring Security can use `User` directly as the authenticated principal:
  - `getUsername()` returns `email`.
  - `getAuthorities()` returns `ROLE_USER`, `ROLE_STAFF` or `ROLE_ADMIN`.
  - Account status flags (`isAccountNonExpired`, `isAccountNonLocked`, `isCredentialsNonExpired`, `isEnabled`) return `true`.
- **`repository/UserRepository.java`**: Extends `JpaRepository<User, Long>` with `findByEmail(String)` and `existsByEmail(String)`.

### DTOs (`dto/`)
Java `record`s keep API payloads immutable and separate from JPA entities (so `password` is never serialized in JSON responses):
- **`RegisterRequest`**: Validates `name` (`@NotBlank`), `email` (`@NotBlank`, `@Email`), and `password` (`@NotBlank`, `@Size(min = 8, max = 100)`).
- **`LoginRequest`**: Validates `email` and `password`.
- **`UserResponse`**: Exposes only `id`, `name`, `email`, `role`, and `createdAt` via `UserResponse.from(User)`.
- **`AuthResponse`**: Wraps `accessToken`, `tokenType` (`"Bearer"`), `expiresInMs`, and `user`.

### Security Layer (`security/` & `config/`)
- **`security/JwtService.java`**:
  - Validates at startup that `app.jwt.secret` is at least 32 UTF-8 bytes (`IllegalArgumentException` otherwise).
  - Builds tokens with `Jwts.builder()` and parses/verifies them with `Jwts.parser().verifyWith(signingKey)`.
- **`security/CustomUserDetailsService.java`**:
  - Implements `UserDetailsService.loadUserByUsername(String email)`.
  - Normalizes email (`trim().toLowerCase(Locale.ROOT)`) before querying `UserRepository`, throwing `UsernameNotFoundException` if missing.
- **`security/JwtAuthenticationFilter.java`**:
  - Extends `OncePerRequestFilter` so it executes once per request before `UsernamePasswordAuthenticationFilter`.
  - Extracts the bearer token, loads the user from DB (ensuring deleted/changed users aren't blindly trusted), validates the token, and sets `SecurityContextHolder`.
  - Catches invalid/expired token exceptions and clears the security context rather than crashing the filter chain, letting Spring Security's `AuthenticationEntryPoint` return a clean `401` on protected routes while public routes remain accessible.
- **`config/SecurityConfig.java`**:
  - Disables CSRF (not needed for stateless bearer-token APIs that don't rely on session cookies).
  - Sets `SessionCreationPolicy.STATELESS`.
  - Permits `DispatcherType.ERROR` so validation/business exceptions (like `400` or `409`) propagate cleanly instead of being turned into `401` on error dispatch.
  - Configures custom JSON `authenticationEntryPoint` (`401 Unauthorized`) and `accessDeniedHandler` (`403 Forbidden`) using `ObjectMapper`.
  - Exposes `PasswordEncoder` (`BCryptPasswordEncoder`) and `AuthenticationManager` beans.

### Service & Controller
- **`service/AuthService.java`**:
  - `register(RegisterRequest)`: Normalizes email, returns `409 Conflict` on duplicate email, hashes password, saves `User` with `Role.USER`, and issues a JWT immediately so users are logged in upon signup.
  - `login(LoginRequest)`: Authenticates via `AuthenticationManager`, converts `AuthenticationException` to `401 Unauthorized` (`"Invalid email or password"` without leaking whether the email exists), and issues a JWT.
- **`controller/AuthController.java`**:
  - `POST /api/auth/register` → `201 Created`
  - `POST /api/auth/login` → `200 OK`
  - `GET /api/auth/me` → Injects `@AuthenticationPrincipal User currentUser` directly from `SecurityContextHolder` and returns `UserResponse`.

### Configuration (`application.properties`)
- Main config ([backend/src/main/resources/application.properties](../backend/src/main/resources/application.properties)):
  ```properties
  app.jwt.secret=${JWT_SECRET:bookit-dev-secret-key-change-me-in-production-32bytes!}
  app.jwt.expiration-ms=${JWT_EXPIRATION_MS:86400000}
  ```
- Test config ([backend/src/test/resources/application.properties](../backend/src/test/resources/application.properties)): Uses in-memory H2 in PostgreSQL compatibility mode (`MODE=PostgreSQL`) with `create-drop` and a dedicated test JWT secret.

---

## 4. Tests Added

1. **`JwtServiceTest`** (4 unit tests):
   - Rejects secrets shorter than 32 bytes.
   - Generates and validates a token for a matching user.
   - Rejects a token validated against a different user.
   - Rejects expired tokens (`JwtException`).
2. **`AuthIntegrationTest`** (5 MockMvc integration tests):
   - Full register → `/api/auth/me` → login flow, confirming `password` is excluded from JSON.
   - Case-insensitive duplicate email rejection (`409 Conflict`).
   - Bean validation rejection on invalid register payload (`400 Bad Request`).
   - Wrong password rejection on login (`401 Unauthorized`).
   - Missing or malformed bearer token rejection on `/api/auth/me` (`401 Unauthorized`).
3. **`EventSecurityIntegrationTest`** (2 MockMvc integration tests):
   - Verifies `/api/health` and `GET /api/events/**` are public.
   - Verifies `POST /api/events` and `DELETE /api/events/{id}` return `401` when unauthenticated, `403` for `USER`, and succeed (`201` / `204`) for `ADMIN`.
