# AccessLease — System Architecture

## 1. Architectural Style

AccessLease follows a **modular monolith** architecture using the MERN stack:
- **Frontend**: React (SPA) built with Vite and styled with Tailwind CSS, communicating with the backend via the browser `Fetch API`.
- **Backend**: Node.js + Express.js REST API (`src/app.js` separated from `src/server.js` for testability with Supertest).
- **Database**: MongoDB accessed via Mongoose ODM.

## 2. Layered Backend Design

```text
HTTP Request
  │
  ▼
Express Middleware (CORS, JSON parser, Rate Limiter)
  │
  ▼
Routes (src/routes/)
  │
  ├── Auth Middleware (JWT verification -> req.user)
  ├── Role Middleware (requireRole('ADMIN' | 'DEVELOPER'))
  ├── Validator Middleware (request body/param validation)
  │
  ▼
Controllers (src/controllers/) — HTTP orchestration & response formatting
  │
  ▼
Services (src/services/) — Business logic, atomic lease enforcement, audit logging
  │
  ▼
Models (src/models/) — Mongoose schemas, indexes, constraints
  │
  ▼
MongoDB (accesslease database)
```

### Key Design Decisions

1. **App / Server Separation (`app.js` vs `server.js`)**:
   - `src/app.js` exports the configured Express instance without binding a port or connecting to MongoDB.
   - `src/server.js` loads environment variables, connects to MongoDB, and starts the HTTP listener.
   - This allows `node --test` + `supertest` to import `app.js` cleanly in tests.
2. **Requests Separate from Leases**:
   - `AccessRequest` captures intent, justification, and approval/rejection history.
   - `AccessLease` captures the granted, enforceable capability (`expiresAt`, `maxUsage`, `usedCount`, `permissions`, `revokedAt`).
3. **Server-Computed Effective Lease State**:
   - Every protected resource operation evaluates `revokedAt === null`, `expiresAt > new Date()`, and `usedCount < maxUsage` inside a single atomic MongoDB `findOneAndUpdate` query.
4. **Consistent API Envelope**:
   - All responses use `{ success: true, message, data, meta? }` or `{ success: false, error: { code, message, details? } }`.
5. **Centralized Error Handling**:
   - Controllers forward errors to `errorHandler.js`, which maps validation, auth, and domain errors to deterministic HTTP status codes without leaking stack traces in production.

## 3. Frontend Architecture

```text
frontend/src/
├── layouts/      # Page shells (MainLayout, DashboardLayout)
├── pages/        # Route-level views (Status, Login, Resources, Requests, Leases, Audit)
├── components/   # Reusable UI primitives (badges, tables, modals, forms)
├── context/      # AuthContext (JWT session state, current user)
├── hooks/        # Custom hooks (useHealthCheck, useAuth, usePolling)
├── services/     # Fetch API clients per domain
├── utils/        # Formatters (remaining time, status badge mapping)
└── styles/       # Tailwind CSS entry
```

In development, Vite runs on `http://localhost:5173` and proxies `/api` or targets `VITE_API_BASE_URL` (`http://localhost:5000/api/v1`) with explicit CORS allowance on the backend.
