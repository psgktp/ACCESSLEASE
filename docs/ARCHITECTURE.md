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
  ├── Lease Middleware (protected routes only)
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
   - A shared lease aggregation computes management and dashboard states. Protected operations check current resource policy and use one conditional lease update for admission and consumption.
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

## 4. Phase 3 request and operation ordering

`requestService.js` uses a conditional update that records the winning approval, rejection, or cancellation on a pending request. Approval stores its final terms and review time in that update. The lease upsert keys on the existing unique `requestId`, uses insert-only fields, and links the persisted lease back to the approved request. Retrying approval completes the same grant after an interrupted lease write or link.

`protectedRoutes.js` binds each operation to a resource key and permission. Express authenticates first and validates configuration input before the `requireLease` middleware. That middleware reads current resource policy, then uses `consumeUsage` to update the selected lease. The operation touches only the matching fictional resource content. Audits distinguish admission, denial, and downstream outcome. These steps span separate MongoDB documents and can be interrupted between writes.

`dashboardService.js` derives role-scoped metrics from users, resources, requests, leases, and audits. It reuses the lease listing aggregation for effective state. Usage counts come from the lease documents so a missed audit write cannot erase spent operations.
