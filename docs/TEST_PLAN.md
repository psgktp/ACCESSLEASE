# AccessLease — Test Plan

## Test execution and data isolation

Run `npm run test:backend` with standalone MongoDB listening on loopback port 27017 and `npm run build:frontend` from the repository root. The Node.js test runner uses Supertest for HTTP assertions against the Express app. Database suites each receive an `accesslease_test_<suite>_<random>` database. Cleanup verifies its exact assigned name, host, and port before clearing collections or dropping that database. Fixtures control lease timestamps and do not wait for real expiration.

## Regression coverage

- `health.test.js` covers service health reporting and unknown routes.
- `auth.test.js` covers registration, duplicate email, role injection, bcrypt's UTF-8 input boundary, login and audit metadata, and missing, invalid, expired, and inactive-account JWTs.
- `rbac.test.js` covers administrator-only user management and account status restrictions.
- `resources.test.js` covers resource validation, administrator management, developer visibility, and exclusion of protected content from catalog responses.
- `database.test.js` covers the idempotent seed, unique lease request ID, lease schema validation, and audit metadata sanitization.

## Phase 3 coverage

| Behavior | Evidence in `backend/tests/core.test.js` |
|---|---|
| Request validation and ownership | Successful creation, rejected identifiers, inactive resources, unsupported permissions, bad integers and limits, unknown fields, owner-scoped list/detail and cancellation |
| Review and approval | Admin review, successful approval and rejection, self-approval guard, request and policy caps, repeat approval, rejected conflicting terms |
| Concurrent decisions and recovery | 12 overlapping approval calls return one lease. Approval races rejection and cancellation. Simulated insert and link errors recover with the same persisted terms and quota. |
| Atomic quota | 20 concurrent protected reads with a five-use lease. Exactly five succeed, 15 return `403 LEASE_EXHAUSTED`, and persisted `usedCount` is five. |
| Access checks | Missing/invalid credentials and lease, wrong owner or resource, wrong permission, expired, scheduled, exhausted, revoked, inactive resource and permission removal |
| Real resource operations | Actual system log and report reads. Configuration validation precedes consumption, a valid patch persists, and an admitted missing-record failure retains the charge. |
| Revocation | One of two concurrent revocations succeeds and the other conflicts. Eight subsequent protected requests are denied. |
| Audits and dashboards | Event types and visibility, database-backed role summaries, shared state calculation and continued quota counting after an injected audit failure |

## Verified results

On 2026-12-13, all 18 baseline tests passed. The final backend suite passed in two overlapping runs, with 33 tests across six suites and zero failures or skips in each run. Each run used local MongoDB 8.3.4. The Vite production build succeeded before and after implementation.

A live loopback HTTP run used the development seed script in a temporary isolated database because the existing development seed passwords were unavailable. All three seeded accounts logged in. The walkthrough verified developer approval denial, admin approval and retry, cross-user lease denial, two operational report records, quota changing from five to four, revocation and the next denial, personal audit visibility, and the admin dashboard. The development database ping returned three resources and seven content records. Configuration writes were verified against isolated MongoDB fixtures.

## Phase 6 security regression and browser verification

Run `npm --prefix backend test`, `npm --prefix frontend test`, and `npm --prefix frontend run build` from the repository root. The baseline passed 33 backend and four frontend tests. The final suite passed 41 backend and seven frontend tests with zero failures or skips, and Vite built the production assets.

New or strengthened checks cover the example JWT secret, signing algorithm restriction, authentication rate limiting, malformed and oversized requests, bcrypt login boundary, metadata validation and pagination, restricted CORS, exact MongoDB expiry and start comparisons, two concurrent administrators, terminal diagnostics, concurrent configuration edits, and stale-session 401 handling. The quota race repeated five admissions and 15 denials with five stored uses.

Actual isolated browser sessions verified both roles concurrently, natural lease expiration, logout after JWT rejection, and offline feedback. The test database was removed after verification. See [Security Review](SECURITY_REVIEW.md) for full observations and limits.
