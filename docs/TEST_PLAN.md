# AccessLease — Test Plan

## 1. Testing Stack

- **Runner**: Node.js native test runner (`node --test`)
- **HTTP Assertions**: `supertest` against `backend/src/app.js`
- **Database**: Dedicated local test database (`accesslease_test`) or isolated test collections cleaned between suites (never modifying unrelated databases).

## 2. Phase-by-Phase Test Coverage

### Phase 1 (Foundation)
- `GET /api/v1/health` returns structured envelope with `status: "UP" | "DEGRADED"` and database status.
- Unknown route returns `404` with `{ success: false, error: { code: "NOT_FOUND" } }`.
- Frontend `npm run build` compiles cleanly with Vite.

### Phase 2 (Authentication, RBAC, Resources & Database — Implemented & Passing)
- `backend/tests/auth.test.js`: Developer registration, duplicate email (`409`), invalid email/password (`400`), admin role injection attempt (`403`), login success/failure/nonexistent account (`401` + secret-free `AuditLog`), JWT missing/invalid/expired/inactive account (`401`), `/auth/me`.
- `backend/tests/rbac.test.js`: `ADMIN` user listing (`passwordHash` excluded), `DEVELOPER` blocked (`403`), role modification blocked (`403`), `ADMIN` status toggle & self-deactivation guard (`400`).
- `backend/tests/resources.test.js`: `ADMIN` resource create/update, invalid config (`400`), duplicate slug (`409`), `DEVELOPER` blocked (`403`), active/inactive visibility policy, `ResourceContent` never exposed by catalog APIs.
- `backend/tests/database.test.js`: Idempotent `seedDatabase()`, `AccessLease` unique `requestId` index & `expiresAt > startsAt` validation, `AuditLog` metadata secret sanitization.
- Each suite runs against an isolated `accesslease_test_<suite>` database and drops it in `after()`.
- *(Original Phase 2 baseline targets:)*
- Password hashing with `bcryptjs` (plaintext never stored or returned).
- Register always forces `DEVELOPER` role even if `role: "ADMIN"` is sent.
- Login returns valid JWT; invalid password returns `401` and writes `AuditLog`.
- Protected routes reject missing/expired/tampered JWT with `401`.
- `ADMIN`-only routes reject `DEVELOPER` with `403`.
- Auth rate limiting triggers `429` after threshold.

### Phase 3 (Requests, Approvals & Leases)
- Developer can create `PENDING` request and cancel their own `PENDING` request.
- Developer cannot approve/reject requests (`403`).
- Admin cannot approve their own request (`403` self-approval guard).
- Approving a request creates a linked `AccessLease` with server-computed `expiresAt`.

### Phase 4 (Access Enforcement Engine)
- **Time enforcement**: Lease with `expiresAt <= now` is rejected (`403 LEASE_EXPIRED`).
- **Usage enforcement**: Lease with `maxUsage: 5` admits exactly 5 operations; 6th returns `403 LEASE_EXHAUSTED`.
- **Concurrency test**: Firing 10 parallel requests against a lease with `maxUsage: 3` admits **at most 3** and rejects 7 atomically.
- **Permission enforcement**: `READ`-only lease attempting `PATCH /protected/app-config/...` returns `403 PERMISSION_DENIED` without consuming quota.
- **Revocation enforcement**: Revoking an active lease immediately blocks subsequent operations (`403 LEASE_REVOKED`).
- **Ownership enforcement**: Developer B cannot use Developer A's lease (`403`).

### Phase 5 (Audit Logs & Analytics)
- Denied and admitted operations create `AuditLog` entries without secrets.
- Dashboard stats return role-scoped aggregations accurately.
