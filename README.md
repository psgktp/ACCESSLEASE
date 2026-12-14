# AccessLease

**Time- and Usage-Bound Access Management and Enforcement System**

AccessLease is a lightweight, full-stack MERN application for requesting, approving, enforcing, and auditing temporary access to protected resources. It was built for the Frigga Cloud Software Developer Intern technical assessment to demonstrate how time-bound, usage-bound, and permission-bound access leases can be enforced atomically on the server.

---

## Project Introduction

### The Problem
In operational environments, static or long-lived user permissions frequently lead to:
- **Excessive standing privileges** where developers retain permanent access to sensitive logs or runtime configuration.
- **Forgotten revocation** when temporary troubleshooting or incident response ends without cleaning up permissions.
- **Unbounded access** where a granted permission allows unlimited operations until manually removed.

### The Solution
AccessLease separates **intent** (`AccessRequest`) from **enforceable capability** (`AccessLease`). Developers request temporary access to specific resources with a justification, requested permissions, duration, and maximum operation count. Administrators review, optionally narrow, and approve those requests—issuing a bounded lease enforced by the backend on every protected operation across three orthogonal dimensions:
- **Time-bound**: Enforced against server/database time (`startsAt <= now < expiresAt`).
- **Usage-bound**: Enforced atomically per operation (`usedCount < maxUsage`).
- **Permission-bound**: Enforced per route action (`READ` or `UPDATE`) against both the lease and the current resource policy.

> [!NOTE]
> AccessLease is an educational and technical-assessment implementation operating on application-owned demonstration resources. It is not a drop-in replacement for a full enterprise IAM or PAM platform.

---

## Key Features

- **Administrator & Developer Authentication**: JWT-based authentication (`HS256`) with `bcryptjs` password hashing, active-account verification in MongoDB, and auth route rate limiting.
- **Role-Based Authorization**: Strict separation between `ADMIN` and `DEVELOPER` routes and personal vs. global data scoping.
- **Protected Resource Catalog**: Admin-managed catalog of protected resources (`system-logs`, `operational-reports`, `app-config`) with per-resource duration, usage, and permission caps.
- **Temporary Access Requests**: Developers submit structured requests with justification, permissions, duration, and operation limits.
- **Approval, Rejection & Cancellation**: Owners can cancel pending requests; administrators can approve (optionally reducing terms) or reject with review notes.
- **Time-Based Lease Enforcement**: Half-open validity window (`startsAt <= now < expiresAt`) evaluated using MongoDB `$$NOW`.
- **Usage-Based Enforcement**: Strict per-operation quota tracking (`usedCount` / `maxUsage`).
- **Permission-Based Enforcement**: Route-level `READ` and `UPDATE` checks against both the lease and active resource policy.
- **Atomic Concurrent Usage Enforcement**: Single-statement conditional MongoDB update prevents race conditions when parallel requests compete for remaining quota.
- **Duplicate Approval Prevention**: Unique `AccessLease.requestId` index and compare-and-update transitions guarantee at most one lease per approved request.
- **Manual Revocation**: Administrators can revoke active leases immediately with a recorded reason.
- **Actual MongoDB-Backed Protected Operations**: Protected `GET` reads and allowlisted `PATCH` configuration updates persist to `resourcecontents` with optimistic version increments.
- **Audit Logs**: Append-only `auditlogs` feed recording authentication, lifecycle, admission, denial, and operation events with sensitive-key redaction.
- **Real Dashboard Statistics**: Role-scoped metrics and Recharts visualizations derived from live MongoDB state.
- **Responsive Light & Dark Interfaces**: Tailwind CSS dark (default) and light slate themes across desktop, tablet, and mobile viewports.

---

## Technical Differentiator

Unlike a basic CRUD dashboard that checks permissions only in the UI or performs non-atomic read-then-write checks, AccessLease enforces authorization on the backend with concurrency-safe database semantics:

1. **Backend Authorization on Protected Operations**: Every protected endpoint in [`backend/src/routes/protectedRoutes.js`](backend/src/routes/protectedRoutes.js) runs `authenticate` followed by `requireLease(resourceKey, permission)` in [`backend/src/middleware/requireLease.js`](backend/src/middleware/requireLease.js).
2. **Atomic MongoDB Conditional Updates**: `consumeUsage()` in [`backend/src/services/leaseService.js`](backend/src/services/leaseService.js) uses a single `AccessLease.findOneAndUpdate` update pipeline that verifies ownership, resource ID, permission, non-revocation, `validTimeWindow()` (`startsAt <= $$NOW < expiresAt`), and `usedCount < maxUsage` while incrementing `usedCount` in one atomic operation.
3. **Concurrent Quota Enforcement**: Because admission and increment occur in a single database operation, parallel requests competing for the final remaining quota cannot all pass a stale JavaScript check.
4. **Deterministic Lease Expiry**: Expiry is evaluated by MongoDB `$$NOW` against `startsAt` (inclusive) and `expiresAt` (exclusive). Frontend countdowns (`LeaseCountdown.jsx`) are purely visual.
5. **Idempotent Approval Recovery**: `approveRequest()` and `ensureLease()` in [`backend/src/services/requestService.js`](backend/src/services/requestService.js) persist `approvedTerms` on the request first and upsert the lease keyed on the unique `requestId` index, allowing safe retry if a process fails mid-approval.
6. **Non-Consuming Denial Diagnostics**: `GET /api/v1/leases/:id` and `GET /api/v1/protected/:resourceKey/denial-check` (`checkTerminalDenial` in [`backend/src/middleware/requireLease.js`](backend/src/middleware/requireLease.js)) inspect terminal lease state (`REVOKED`, `EXPIRED`, `EXHAUSTED`) without consuming usage quota, and return identical `403 INVALID_LEASE` responses for unknown and foreign leases.

---

## Technology Stack

| Layer | Technologies & Resolved Manifest Versions |
| --- | --- |
| **Runtime** | Node.js (ES Modules, `"type": "module"`) |
| **Backend API** | Express `^4.21.2`, CORS `^2.8.5`, dotenv `^16.4.7`, `express-rate-limit` `^8.7.6` |
| **Authentication & Security** | `jsonwebtoken` `^9.0.3` (`HS256`), `bcryptjs` `^3.0.3` |
| **Database & ODM** | MongoDB, Mongoose `9.13.4` |
| **Frontend SPA** | React `^19.0.0`, React DOM `^19.0.0`, React Router `^7.18.7`, Vite `^6.2.0` |
| **Styling & UI** | Tailwind CSS `^3.4.17`, PostCSS `^8.5.1`, Autoprefixer `^10.4.20`, Lucide React `^1.91.0`, Recharts `^3.11.3` |
| **Testing** | Node.js built-in test runner (`node --test`), Supertest `^7.0.0` |

---

## Architecture

### System Architecture

```mermaid
flowchart LR
    UI["React 19 SPA (Vite + Tailwind)"] -->|Fetch API + Bearer JWT + x-lease-id| API["Express REST API (/api/v1)"]
    subgraph Backend["Express Backend (backend/src)"]
        API --> Auth["auth.js (JWT + Active User)"]
        Auth --> Role["authorize.js (ADMIN / DEVELOPER)"]
        Auth --> LeaseMW["requireLease.js (Lease Enforcement)"]
        Role --> Controllers["Controllers & Validators"]
        LeaseMW --> Services["Business Services"]
        Controllers --> Services
        Services --> Audit["auditService.js (Sanitized Logs)"]
    end
    Services --> DB[("MongoDB (6 Collections)")]
    Audit --> DB
```

### Access Request & Approval Workflow

```mermaid
flowchart TD
    Dev["Developer"] -->|POST /requests| Req["Pending AccessRequest"]
    Dev -->|PATCH /requests/:id/cancel| Cancelled["CANCELLED"]
    Admin["Administrator"] -->|POST /requests/:id/reject| Rejected["REJECTED"]
    Admin -->|POST /requests/:id/approve| Approve["Compare-and-Update Request (approvedTerms)"]
    Approve --> Upsert["ensureLease() Upsert on unique requestId"]
    Upsert --> Lease["ACTIVE AccessLease (startsAt, expiresAt, maxUsage, permissions)"]
    Lease -->|POST /leases/:id/revoke| Revoked["REVOKED"]
    Lease -->|now >= expiresAt| Expired["EXPIRED"]
    Lease -->|usedCount >= maxUsage| Exhausted["EXHAUSTED"]
```

### Atomic Usage Enforcement Sequence

```mermaid
sequenceDiagram
    participant C as Developer Client
    participant A as auth.js
    participant R as requireLease.js
    participant L as leaseService.consumeUsage
    participant M as MongoDB (accessleases)
    participant P as protectedRoutes.js

    C->>A: GET/PATCH /api/v1/protected/:key (Bearer JWT, x-lease-id)
    A-->>R: Authenticated req.user
    R->>M: Check active Resource & allowedPermissions
    R->>L: consumeUsage(leaseId, userId, resourceId, permission)
    L->>M: findOneAndUpdate({ _id, userId, resourceId, permissions, revokedAt: null, startsAt <= $$NOW < expiresAt, usedCount < maxUsage }, $inc usedCount +1)
    alt Document Matched & Updated
        M-->>L: Updated Lease
        L-->>R: Admitted
        R->>M: Audit RESOURCE_ACCESS_ADMITTED
        R-->>P: Next()
        P->>M: Read or Update resourcecontents
        P->>M: Audit RESOURCE_OPERATION_COMPLETED
        P-->>C: 200 OK + data + remainingUsage
    else No Match
        M-->>L: null
        L->>M: Scoped read to classify denial reason
        L-->>R: Denial code (REVOKED / EXPIRED / PERMISSION_DENIED / EXHAUSTED / NOT_STARTED / INVALID_LEASE)
        R->>M: Audit RESOURCE_ACCESS_DENIED
        R-->>C: 403 Forbidden (usedCount unchanged)
    end
```

---

## Folder Structure

```text
ACCESSLEASE/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment validation & MongoDB connection
│   │   ├── controllers/     # HTTP request/response orchestration
│   │   ├── middleware/      # Auth, RBAC, rate limiting, lease enforcement, error handler
│   │   ├── models/          # Mongoose schemas & indexes (6 collections)
│   │   ├── routes/          # Express route definitions under /api/v1
│   │   ├── scripts/         # Idempotent development database seed script
│   │   ├── services/        # Business logic, atomic lease engine, audit service
│   │   ├── utils/           # Response envelope, input parsers, AppError
│   │   ├── validators/      # Request, approval, resource, user, config validators
│   │   ├── app.js           # Express app export (for server & Supertest)
│   │   └── server.js        # HTTP server entry point
│   ├── tests/               # 6 automated backend test suites (45 tests)
│   └── .env.example         # Backend environment template
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable UI primitives, badges, tables, modals, countdown
│   │   ├── context/         # AuthContext (in-memory JWT), ThemeContext, ToastContext
│   │   ├── hooks/           # Custom hooks (useAuth, useTheme, useToast, useHealthCheck)
│   │   ├── layouts/         # AppLayout shell (sidebar, topbar, responsive drawer)
│   │   ├── pages/           # Admin, Developer, Auth, Profile, and Status pages
│   │   ├── services/        # Fetch API domain clients
│   │   ├── styles/          # Tailwind CSS entry & theme styles
│   │   └── utils/           # Workspace helpers, formatters, status mappings
│   ├── tests/               # Automated frontend unit/helper suite (7 tests)
│   └── .env.example         # Frontend environment template
├── docs/
│   ├── evidence/            # Preserved Phase 7 Code0 conversation transcript
│   ├── screenshots/         # Genuine application screenshots
│   └── *.md                 # Architecture, DB, API, Security, Test, Demo & Code0 docs
├── .gitignore
├── package.json             # Monorepo convenience scripts
└── README.md
```

---

## Database Overview

AccessLease persists data across **six MongoDB collections**:

| Collection | Purpose | Key Indexes & Constraints |
| --- | --- | --- |
| `users` | Administrator and Developer accounts (`name`, `email`, `passwordHash`, `role`, `isActive`) | Unique `email`; `{ role, isActive }` |
| `resources` | Protected resource catalog (`key`, `name`, `allowedPermissions`, `maxDurationMinutes`, `maxUsageLimit`, `isActive`) | Unique `key` |
| `accessrequests` | Access intent, requested terms, status (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), and `approvedTerms` | `{ userId, status, createdAt }`, `{ status, createdAt }`, `{ resourceId, status }` |
| `accessleases` | Enforceable temporary grants (`startsAt`, `expiresAt`, `maxUsage`, `usedCount`, `permissions`, `revokedAt`) | **Unique `requestId`** (prevents duplicate leases per request), `{ userId, expiresAt }`, `{ resourceId, expiresAt }` |
| `auditlogs` | Append-only event stream for auth, lifecycle, admission, denial, and operations | `{ createdAt: -1 }`, `{ actorId, createdAt: -1 }`, `{ action, outcome, createdAt: -1 }`, `{ leaseId, createdAt: -1 }` |
| `resourcecontents` | Application-owned demonstration logs, reports, and runtime config records with `version` | Unique `{ resourceId, recordKey }`, `{ resourceKey, updatedAt }` |

See [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) for full schema definitions and pipeline details.

---

## Installation and Setup

### Prerequisites
- **Node.js** (`>=20.19.0` or `>=22.0.0` per locked Mongoose and Vite engines; verified on `v26.13.1`) and **npm**
- **MongoDB** (v7+ or v8+; verified on v8.3.4) running locally on `127.0.0.1:27017` (or a reachable MongoDB URI)
- **Git**

### 1. Clone the Repository
```bash
git clone https://github.com/psgktp/ACCESSLEASE.git
cd ACCESSLEASE
```

### 2. Install Dependencies
```bash
npm --prefix backend ci
npm --prefix frontend ci
```
*(You may also use `npm --prefix backend install` and `npm --prefix frontend install`.)*

### 3. Start MongoDB
Ensure your local `mongod` service is running on port `27017` (for example via your OS service manager, Docker `mongo` container, or `mongod --dbpath <path>`).

### 4. Configure Backend Environment
Copy `backend/.env.example` to `backend/.env`:
- **macOS / Linux**: `cp backend/.env.example backend/.env`
- **Windows PowerShell**: `Copy-Item backend\.env.example backend\.env`

Generate a secure random 32+ character `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Edit `backend/.env` and set:
- `JWT_SECRET` to your generated secret (must not start with `replace_` and must be at least 32 characters).
- `SEED_ADMIN_PASSWORD` and `SEED_DEV_PASSWORD` to your chosen local development passwords (must not start with `replace_` and must be within 72 UTF-8 bytes).

### 5. Configure Frontend Environment
Copy `frontend/.env.example` to `frontend/.env`:
- **macOS / Linux**: `cp frontend/.env.example frontend/.env`
- **Windows PowerShell**: `Copy-Item frontend\.env.example frontend\.env`

Default `VITE_API_BASE_URL=http://localhost:5000/api/v1` matches the local backend.

### 6. Seed Development Data
```bash
npm run seed:backend
```

### 7. Start Backend and Frontend
Run in two separate terminals from the repository root:
```bash
# Terminal 1 — Backend API (watch mode) or use `npm run start:backend`
npm run dev:backend

# Terminal 2 — Frontend Vite dev server
npm run dev:frontend
```

### Application URLs
- **Frontend SPA**: `http://localhost:5173`
- **Backend API Base**: `http://localhost:5000/api/v1`
- **Health Check**: `http://localhost:5000/api/v1/health`

---

## Demonstration Accounts

The idempotent seed script (`backend/src/scripts/seed.js`) creates three accounts using the `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_DEV_PASSWORD` values from your local environment:

| Role | Name | Email | Password Source |
| --- | --- | --- | --- |
| `ADMIN` | AccessLease Admin | `admin@accesslease.local` (or `SEED_ADMIN_EMAIL`) | `SEED_ADMIN_PASSWORD` |
| `DEVELOPER` | Aarav Nair | `aarav.nair@accesslease.local` | `SEED_DEV_PASSWORD` |
| `DEVELOPER` | Maya Patel | `maya.patel@accesslease.local` | `SEED_DEV_PASSWORD` |

It also seeds three protected resources (`system-logs`, `operational-reports`, `app-config`) and seven fictional `resourcecontents` records.

---

## Application Usage

A typical end-to-end demonstration flow (detailed in [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)):

1. **Developer logs in** at `/login` (`aarav.nair@accesslease.local`).
2. **Developer requests temporary access** from `/developer/resources` (e.g., `app-config` or `operational-reports` with `READ`, 30m, 2 ops).
3. **Administrator reviews and approves** the pending request in `/admin/requests`, creating an `ACTIVE` lease.
4. **Developer performs a protected resource operation** in `/developer/workspace` by clicking an explicit Read or Update button.
5. **Usage quota decreases** (`0 / 2` → `1 / 2` → `2 / 2`) in MongoDB and updates in the UI.
6. **Further access is denied after exhaustion** with `403 LEASE_EXHAUSTED` and zero additional quota consumed.
7. **A separate lease demonstrates expiry**: once `expiresAt` is reached (`startsAt <= now < expiresAt`), requests return `403 LEASE_EXPIRED`.
8. **A separate lease demonstrates revocation**: an administrator revokes an active lease in `/admin/leases`, causing subsequent operations to return `403 LEASE_REVOKED`.
9. **Audit logs record the actions**: `/admin/audit-logs` and `/developer/history` display request, approval, admission, operation, and denial events.

---

## API Documentation

All endpoints are mounted under `/api/v1` and return a standardized `{ success, message, data, meta? }` or `{ success, error: { code, message } }` envelope.

- **Authentication**: Protected endpoints require `Authorization: Bearer <token>`.
- **Lease Selection**: Endpoints under `/api/v1/protected/*` require an owned lease identifier via the `x-lease-id` header (or `leaseId` query parameter).

| Endpoint Group | Base Path | Purpose |
| --- | --- | --- |
| Health | `/api/v1/health` | API and MongoDB readiness status |
| Auth | `/api/v1/auth` | Register developer, login, current profile (`/me`) |
| Users | `/api/v1/users` | Admin user listing, details, active/inactive toggle |
| Resources | `/api/v1/resources` | Protected resource catalog and policy management |
| Requests | `/api/v1/requests` | Submit, list, cancel, approve, and reject access requests |
| Leases | `/api/v1/leases` | List leases, view effective state, revoke active leases |
| Protected Operations | `/api/v1/protected` | Lease-enforced `GET` reads, `PATCH /app-config`, and `/denial-check` |
| Audit Logs | `/api/v1/audit-logs` | Role-scoped audit trail queries |
| Dashboard | `/api/v1/dashboard` | Admin and Developer aggregated metrics |

See [docs/API_CONTRACT.md](docs/API_CONTRACT.md) for complete request/response schemas and error codes.

---

## Testing

### Commands
```bash
npm run test:backend          # Runs all 6 backend test suites (requires local MongoDB)
npm --prefix frontend test    # Runs frontend helper & component logic tests
npm run build:frontend        # Verifies Vite production bundle
```

### Verified Results
- **Backend**: **45 tests passed** across 6 suites (`health`, `auth`, `rbac`, `resources`, `database`, `core`), **0 failed, 0 cancelled, 0 skipped**.
- **Frontend**: **7 tests passed** across 1 suite, **0 failed, 0 cancelled, 0 skipped**.
- **Total**: **52 passing tests**.
- **Production Build**: `vite build` exited 0 cleanly.
- **Dependency Audits**: `npm --prefix backend audit --json` and `npm --prefix frontend audit --json` both reported **0 known vulnerabilities**.
- **Concurrency Verification**:
  - **20 concurrent protected reads** against a **5-use lease** admitted **5** requests (`200 OK`, `usedCount = 5`) and denied **15** (`403 LEASE_EXHAUSTED`).
  - **12 concurrent approval calls** from two administrators produced **1** persisted lease.
  *(Note: These results verify atomic single-document MongoDB semantics under local test concurrency and do not imply unlimited horizontal scalability.)*

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) and [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) for full test matrices and security findings.

---

## Screenshots

| View | Screenshot |
| --- | --- |
| **Login Page (Light)** | ![Login Page](docs/screenshots/02-login-after-admin-e2e.png) |
| **Developer Overview (Dark)** | ![Developer Overview](docs/screenshots/05-developer-overview-dark.png) |
| **Resource Catalog (Dark)** | ![Resource Catalog](docs/screenshots/06-resource-catalog-dark.png) |
| **Developer Access Requests (Light)** | ![Developer Requests](docs/screenshots/01-developer-requests-light.png) |
| **Admin Overview (Dark)** | ![Admin Overview](docs/screenshots/07-admin-overview-dark.png) |
| **Admin Approval Dialog (Dark)** | ![Admin Approval Dialog](docs/screenshots/08-admin-approval-dialog-dark.png) |
| **Active Lease & Protected Read (Dark)** | ![Protected Resource Read](docs/screenshots/09-protected-resource-read-dark.png) |
| **Active `app-config` Lease Countdown (Light)** | ![App Config Lease](docs/screenshots/04-app-config-update-light.png) |
| **Usage Exhaustion Denial `403 LEASE_EXHAUSTED` (Dark)** | ![Usage Exhaustion Denial](docs/screenshots/10-usage-exhaustion-denial-dark.png) |
| **Revoked Lease Denial `403 LEASE_REVOKED` (Dark)** | ![Revoked Lease Denial](docs/screenshots/03-revoked-lease-denial-dark.png) |
| **Admin Security Audit Logs (Dark)** | ![Admin Audit Logs](docs/screenshots/11-admin-audit-logs-dark.png) |

---

## AI-Assisted Development Experience

AccessLease was developed using structured human-guided AI workflows with independent verification at each milestone:

- **ChatGPT**: Planning, problem framing, architecture discussion, phase instructions, and documentation review.
- **Google Antigravity**: Initial project foundation, backend models/auth/RBAC/seed foundation, React frontend implementation, full-stack browser integration, and Phase 9 documentation/evidence packaging.
- **Codex**: Core authorization engine implementation (atomic lease consumption, concurrency-safe approvals, protected operations, dashboards), Phase 6 independent security review and remediation, and Phase 8 independent final verification.
- **Frigga CodeZero (Code0)**: Used during Phase 7 through its **VS Code interface with Codex as the configured AI provider** for three targeted code review and test-hardening activities (commit `98f5cfc`):
  1. **Access Duration Validation** (`backend/src/validators/accessValidators.js`, `backend/tests/core.test.js`): Extracted shared `MIN_DURATION_MINUTES` (`1`) and `MAX_DURATION_MINUTES` (`1440`) constants and added boundary (`1`, `1440`, `0`, `1441`), explicit `null` approval, and lowered-resource-cap regression tests.
  2. **Lease Expiration Boundary Testing** (`backend/src/services/leaseService.js` reviewed, `backend/tests/core.test.js` updated): Added deterministic 5-instant MongoDB aggregation coverage (`startsAt - 1ms`, `startsAt`, `expiresAt - 1ms`, `expiresAt`, `expiresAt + 1ms`) without sleeps, confirming zero quota consumption after expiry.
  3. **Authorization Error Handling** (`backend/src/middleware/requireLease.js`, `backend/tests/core.test.js`): Extracted shared `leaseDenialError(code)` helper and added regression tests for overlapping denial precedence, full response equivalence between unknown and foreign lease IDs on `/denial-check`, and unchanged `usedCount`/`lastUsedAt` on denial.

See [docs/CODE0_DEVELOPMENT_LOG.md](docs/CODE0_DEVELOPMENT_LOG.md) and [docs/evidence/CODE0_CONVERSATION.txt](docs/evidence/CODE0_CONVERSATION.txt) for complete verbatim evidence.

---

## Known Limitations

- **Application-Owned Demonstration Resources**: Protected operations act on fictional MongoDB records (`resourcecontents`) rather than external cloud or production infrastructure.
- **Standalone MongoDB Cross-Document Scope**: Single-document lease updates are atomic, whereas approval-to-lease linking, resource policy reads, content writes, and audit writes span separate documents without multi-document transactions.
- **Concurrent Resource Policy Races**: Resource `isActive` and `allowedPermissions` are read before `consumeUsage`; a simultaneous resource policy change can race an in-flight authorization decision.
- **Quota Consumed on Admission**: Usage quota is incremented upon admission before the downstream content operation executes; a downstream operation failure does not refund the admitted unit.
- **Best-Effort Audit Persistence**: Audit writes catch persistence errors so primary operations are not blocked; audit-derived counters can miss events if an audit write fails.
- **Non-Tamper-Proof Audit Records**: Audit logs are append-only in application logic but are not cryptographically signed or chained.
- **In-Memory Frontend JWT Storage**: Holding the JWT strictly in React memory (`AuthContext`) prevents `localStorage` token exposure, which means refreshing the browser tab requires signing in again.
- **Production Deployment Hardening**: TLS termination, reverse-proxy `trust proxy` configuration, and production hosting/monitoring are outside this local verification scope.

---

## Future Enhancements

The following capabilities are **not implemented** and represent realistic next steps:
- External target adapters (e.g., proxying short-lived credentials or API calls to real cloud/DB services).
- MongoDB replica-set multi-document transactions for approval-to-lease and policy-check atomicity.
- Cryptographic hash chaining or external SIEM forwarding for tamper-evident audit logs.
- HttpOnly refresh-token cookies to support seamless browser refresh without `localStorage` exposure.
