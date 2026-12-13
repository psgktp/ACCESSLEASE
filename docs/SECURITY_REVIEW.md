# AccessLease Phase 6 Security Review

## Scope and baseline

On 2026-12-13, Codex reviewed the clean Phase 5 checkpoint `83e0f7d` against the application, existing documentation, locked dependencies, MongoDB, and live browser behavior. Review covered authentication, all registered routes, request and lease workflows, protected operations, request validation, data exposure, audit, frontend state, dashboards, and repository history. Baseline results were 33 backend and four frontend tests passing. Standalone MongoDB 8.3.4 responded and contained three resources and seven content records. Vite built an 841.00 kB initial JavaScript chunk (242.78 kB gzip).

## Route authorization inventory

Paths use the `/api/v1` prefix. A JWT means a valid, unexpired HS256 token and an active MongoDB account. Roles come from the account record. Express can serve a HEAD variant of GET routes when one is available. Protected record routes explicitly return 405 for HEAD, and the diagnostic HEAD has the same ownership check and no quota or content access. CORS also answers preflight requests.

| Method | Endpoint | Auth | Role | Scope | Lease and permission |
|---|---|---|---|---|---|
| GET | `/health` | Public | Any | Connection state only | None |
| POST | `/auth/register` | Public, rate-limited | Any | Creates a developer | None |
| POST | `/auth/login` | Public, rate-limited | Any | Credentials for the account | None |
| GET | `/auth/me` | JWT | Admin or developer | Current account | None |
| GET | `/users` | JWT | Admin | Paginated user metadata | None |
| GET | `/users/:id` | JWT | Admin | User metadata | None |
| PATCH | `/users/:id/status` | JWT | Admin | Account status only, with self-deactivation blocked | None |
| GET | `/resources` | JWT | Admin or developer | All metadata for admin, active metadata for developer | None |
| GET | `/resources/:id` | JWT | Admin or developer | Same metadata policy as list | None |
| POST | `/resources` | JWT | Admin | Catalog metadata | None |
| PATCH | `/resources/:id` | JWT | Admin | Allowlisted catalog fields | None |
| POST | `/requests` | JWT | Admin or developer | Creates for current account | None |
| GET | `/requests` | JWT | Admin or developer | All for admin, own for developer | None |
| GET | `/requests/:id` | JWT | Admin or developer | Admin or owner | None |
| PATCH | `/requests/:id/cancel` | JWT | Admin or developer | Owner, pending only | None |
| POST | `/requests/:id/approve` | JWT | Admin | Self-approval blocked. Pending decision or compatible retry. | None |
| POST | `/requests/:id/reject` | JWT | Admin | Pending only | None |
| GET | `/leases` | JWT | Admin or developer | All for admin, own for developer | None |
| GET | `/leases/:id` | JWT | Admin or developer | Admin or owner | None |
| POST | `/leases/:id/revoke` | JWT | Admin | Any lease, once | None |
| GET | `/protected/system-logs` | JWT | Admin or developer | Own lease for System Logs | Active lease with `READ` |
| GET | `/protected/operational-reports` | JWT | Admin or developer | Own lease for Operational Reports | Active lease with `READ` |
| GET | `/protected/app-config` | JWT | Admin or developer | Own lease for Application Configuration | Active lease with `READ` |
| PATCH | `/protected/app-config` | JWT | Admin or developer | Own lease for Application Configuration | Active lease with `UPDATE` |
| GET | `/protected/{system-logs,operational-reports,app-config}/denial-check` | JWT | Admin or developer | Three fixed paths. Own lease for the route resource. | Terminal lease for a denial result. Read-only check. |
| GET | `/audit-logs` | JWT | Admin or developer | All for admin, own account activity for developer | None |
| GET | `/dashboard/stats` | JWT | Admin or developer | Global for admin, personal for developer | None |

Local HTTP tests verified role gates and request, lease, audit, and dashboard scoping. Requests with a missing, foreign, invalid, or wrong-resource lease could not retrieve protected data. Admin metadata access did not grant content access. A READ-only lease could not update configuration. Catalog responses omit content and there is no generic contents route. Audit queries accept a typed actor filter only for admins. Writes derive the actor from the session or identified authentication target and exclude credentials and protected payloads. The application exposes no audit modification route.

## Confirmed application findings

The table gives local review conditions and the observed defect for each finding. Regression checks verify the corrected invariant against isolated fixtures.

| ID and severity | Files and functions | Review condition and prior behavior | Expected behavior and fix | Regression and status |
|---|---|---|---|---|
| P6-01 **HIGH** | `backend/src/config/env.js`, startup JWT validation | A copy of the example environment was accepted by the length-only check, even when the known placeholder was unchanged. The review environment used a non-placeholder secret. | Startup rejects placeholders and short values. Start with a random secret of at least 32 characters. | `auth.test.js` starts a child process with the example value and expects failure. **Verified.** |
| P6-02 **HIGH** | `workspaceHelpers.js` `getDeniedTestConfig`, `LeaseWorkspace.executeDeniedTest`, `requireLease.js` | Phase 5 correctly aimed an exhausted supported lease at its own resource. Other selections could still choose an unrelated configuration PATCH or dispatch a real quota-consuming read based on displayed metadata. | A dedicated server diagnostic only checks owned terminal leases for the selected fixed resource. It cannot read content, mutate it, or spend quota. An active lease returns 409. | `core.test.js` verifies terminal outcomes, several scope cases, unchanged count and configuration, and separate audit events. `frontend.test.js` verifies endpoint and method. Natural expiry confirmed in a browser. **Verified.** |
| P6-03 **MEDIUM** | `ProtectedWorkspacePage.jsx`, `AuthContext.jsx`, `ProtectedRoute.jsx`, `apiClient.js` | A response pending during lease selection could update shared workspace state. A late 401 could clear the current session after a different sign-in. | Mount protected state by user and lease, abort obsolete workspace requests, and accept auth and profile responses only for the current attempt or session. | Delayed prior-session 401 test passed. Dual-role, normal session expiry, and logout state paths were reviewed. A live delayed response during a lease switch was **not exercised**. |
| P6-04 **MEDIUM** | `authValidators.js` `validateLogin`, `seed.js` `seedDatabase` | Registration enforced the bcrypt byte limit while login and seed accepted values outside it. Comparison and hashing could silently drop bytes. | Login and seeding now enforce the same 72 UTF-8 byte limit. | `auth.test.js` verifies the exact multibyte boundary and rejection above it. **Verified.** |
| P6-05 **MEDIUM** | `formatters.js` `computeRemainingSeconds`, `LeaseCountdown.jsx`, `leaseService.js` | The UI could report zero in the final fractional second and refresh metadata too early. | Round positive fractions up. Workspace expiry refresh has a stable callback and lease summaries use MongoDB time. | Test at one millisecond before expiry and exact expiry, shared MongoDB predicate checks, and natural expiry in browser. **Verified.** |
| P6-06 **MEDIUM** | `userValidators.js`, `resourceValidators.js`, `authValidators.js`, `errorHandler.js` | Metadata endpoints silently discarded unrelated fields. The user page filter accepted coercion and very large offsets. Oversized JSON could lack a specific error code. | Require explicit fields, validate numeric query primitives, cap page and limit, and return a stable 413 response. | HTTP tests for roles, unknown fields, repeated and excessive paging, malformed auth bodies, and oversized input. **Verified.** |
| P6-07 **MEDIUM** | `LeaseWorkspace.executeConfigUpdate` | The workspace sent every displayed configuration field on save, so changing one field could overwrite other values read earlier or taken from defaults. | Send only edited fields for the selected record. The existing atomic dotted-path update preserves disjoint writes and increments the version per operation. | Concurrent disjoint HTTP writes persisted both edits and incremented the version twice. Browser changed the log level and retained the other values. **Verified.** |
| P6-08 **LOW** | `getDatabaseStatus`, `app.js` | Public health exposed MongoDB topology details, and API responses lacked an explicit no-store policy. | Publish connection state only. Set `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`. Remove the Express version header. | Health and CORS HTTP assertions passed. **Verified.** |
| P6-09 **LOW** | `frontend/src/App.jsx` | Eager dashboard imports included charts in the initial 841.00 kB JavaScript chunk. | Lazy-load both role dashboard routes. | Final initial chunk is 395.17 kB (114.09 kB gzip), about 53% smaller. Both roles opened their dashboards in the live dev browser. **Verified.** |

## Dependency advisories and repository

**P6-D1 — CRITICAL dependency advisory.** Running `npm --prefix backend audit --json` against the Phase 5 lockfile reported two critical package entries because Mongoose inherited the installed MongoDB driver's advisories. Driver 6.20.0 was affected by a critical SRV validation advisory, a high-severity reply-isolation advisory involving timeouts, and a moderate OIDC advisory. The standard local deployment uses a direct loopback URI and the review did not identify use of SRV or OIDC. Audit severity describes the dependency, and the review did not establish compromise of this application. [SRV advisory](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) · [Reply isolation advisory](https://github.com/advisories/GHSA-77w5-j825-v4qm) · [OIDC advisory](https://github.com/advisories/GHSA-c5cf-gf4q-92vj)

The backend now locks Mongoose 9.13.4 and driver 7.9.1. The update explicitly enables the lease aggregation pipeline and adopts `returnDocument: 'after'` for affected writes. Full MongoDB-backed tests passed on the updated dependency. Both final `npm audit` reports returned zero findings. The frontend had zero at baseline and its lockfile was unchanged. [Mongoose migration guide](https://mongoosejs.com/docs/migrating_to_9.html)

The tracked file inventory and filename-only history scan identified the two environment examples, a test-only signing value, and no committed private keys, database files, or working environment files. The reviewed screenshots contain fictional fixture information and no visible passwords or bearer tokens. A pattern-based scan has limited coverage. The browser fixture and its credentials were temporary, and its guarded test database was removed.

## Concurrency, consistency, and dashboard checks

- Twenty concurrent protected reads against a five-operation lease produced five HTTP 200 responses and 15 HTTP 403 responses with `LEASE_EXHAUSTED`. MongoDB stored `usedCount = 5`. Twenty matching admission or denial events were verified in the fixture.
- The atomic lease predicate uses MongoDB `$$NOW`, matches the owner, resource, and permission, and includes revocation, start, expiry, and quota. MongoDB ran the same predicate with an exact shared boundary, excluding equality at expiry and including equality at start. HTTP fixtures verified expired reads consume no quota. Admission time is the database command's time, so response delivery can occur later.
- Twelve requests from two authorized reviewers returned one lease. Rejection and cancellation races each had one winning terminal transition. Injected lease-insert and request-link failures recovered by retry. The unique index was checked through MongoDB. An approval can be visible before its lease exists. A recorded lease can be used before the request link is repaired.
- Revocation and admission serialize on the lease document. Policy is read from another document and can change after that read. A prior admission can finish after revocation or expiry, and an admitted operation can spend quota even if the content operation fails. Simultaneous writes to the same configuration field retain the last committed value.
- Dashboard and lease list use the same effective-state precedence. Fixtures checked active, expired, exhausted, revoked, stored admission and denial counts, pending requests, and personal isolation. Admission counts come from lease counters. Denial and activity totals reflect successful audit writes. Independent queries may see different points in time under concurrent traffic. Deep pages and large historical collections can still require scanning.
- Event writes are best effort. Injected audit failure left the primary operation and counter intact. Diagnostic terminal confirmations have their own audit action and do not add to the protected-operation denial counter. Production transport and deployment configuration were outside this local verification. Existing legacy bcrypt hashes cannot reveal whether an old password was truncated. Users with an older longer password need a replacement credential.

## Browser integration and final verification

All four Phase 5 open scenarios were verified in actual browser tabs on loopback, using an isolated MongoDB database and a short fixture JWT lifetime. The operating system clock and normal application configuration were unchanged.

| Scenario | Live result |
|---|---|
| Simultaneous admin and developer sessions | Both role-specific dashboards and navigation were visible in separate tabs at the same time. |
| Natural lease expiration | The developer workspace loaded with `ACTIVE` and a 35-second countdown. It transitioned to `EXPIRED` without a manual refresh or clock change. The diagnostic returned `403 LEASE_EXPIRED` and usage stayed at 2/5 after two explicit operations. |
| Backend offline | After stopping the isolated API listener while keeping the frontend up, profile sync displayed the backend-unreachable error and kept the logged-in view. |
| JWT expiry in an active tab | The authenticated tab stayed open until its fixture JWT elapsed. The next profile sync cleared the session and rendered the sign-in page with the expiry notice. |

A live protected configuration read and update returned HTTP 200, changed the log level, and displayed version 2. The post-test development database still contained three resources and seven content records. Automated verification passed **41 backend tests and seven frontend tests**, with zero failures or skips. The frontend production build passed. A live stale lease-switch response and real deployment under proxy or load-balancer settings were not exercised.

## Phase 7 Code0 candidates

- **Duration validation** — [accessValidators.js](../backend/src/validators/accessValidators.js) `requestInput` and `approvalInput`, [requestService.js](../backend/src/services/requestService.js) `checkTerms`, and the duration cases in [core.test.js](../backend/tests/core.test.js). A focused extension is to add lower and upper cap cases when administrator policy changes between submission and approval.
- **Expiration boundary tests** — [leaseService.js](../backend/src/services/leaseService.js) `validTimeWindow` and `consumeUsage`, and the boundary case in [core.test.js](../backend/tests/core.test.js). Equality is already covered. A small follow-up is a deterministic table checking one millisecond before, at, and after both boundaries.
- **Authorization wording** — [requireLease.js](../backend/src/middleware/requireLease.js) `DENIALS`, `requireLease`, and `checkTerminalDenial`, plus the protected operations error table in [API_CONTRACT.md](API_CONTRACT.md). Compare actual code and text with the contract and preserve the same response for unknown, foreign, and wrong-resource lease IDs.

The verified local build is ready for Phase 7. Codex completed the review, fixes, tests, dependency update, browser verification, and documentation.
