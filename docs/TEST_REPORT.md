# AccessLease Phase 8 test report

**Date** 2026-12-14

**Status** Local verification complete. Ready for Phase 9 evidence collection.

**Baseline** Phase 6 checkpoint `182cf9b`. The three Phase 7 Code0 changes were present in the working tree and were reviewed and preserved in local commit `068aa33`. The Phase 8 report and development log are in a separate documentation commit.

## Environment and database safety

Verification ran from `D:\mernproject` on Windows NT `10.0.26300.0` using PowerShell, Node.js `26.13.1`, npm `11.20.0`, Git `2.56.1.windows.2`, MongoDB `8.3.4`, and Vite `6.4.6`.

A read-only MongoDB ping to `127.0.0.1:27017` succeeded before testing. The existing harness creates a random `accesslease_test_<suite>_<suffix>` database per MongoDB-backed suite. It checks the exact assigned name, host, and port before clearing collections or dropping that suite's database. There were zero `accesslease_test_*` databases before and after the run. Development collection counts matched before and after, including three resources and seven protected content records. All test writes and cleanup used the guarded fixtures.

## Commands and observed results

On Windows, the npm commands below were executed through `npm.cmd`.

| Command | Outcome |
| --- | --- |
| `git status --short --branch`, `git log --oneline`, `git diff 182cf9b` | Reviewed the local history and all three changed files |
| `npm --prefix backend test` | 45 passed across six suites. 0 failed, 0 cancelled, 0 skipped, 0 TODO |
| `npm --prefix frontend test` | 7 passed across one suite. 0 failed, 0 cancelled, 0 skipped, 0 TODO |
| `npm --prefix frontend run build` | Exit 0. Vite transformed 2,906 modules and emitted `frontend/dist`. The main JavaScript chunk was 395.17 kB and the largest chunk was 439.34 kB |
| `git diff --check`, `git diff --cached --check`, `git diff --check 182cf9b` | Passed. Git reported line-ending conversion notices for the original unstaged Code0 files |
| `npm --prefix backend audit --json`, `npm --prefix frontend audit --json` | Both exited 0 and reported zero known advisories at every severity |
| `npm --prefix backend ls --depth=0`, `npm --prefix frontend ls --depth=0` | Installed direct dependency versions matched their lockfiles. A Node.js comparison also confirmed the direct dependency declarations in both manifests match the lockfile roots |

Supplementary Node.js checks verified MongoDB connectivity and cleanup, explicit null handling, and the four tracked PNG headers and dimensions. Git tracked-file and history-filename checks covered local environment files, private-key filenames, local database artifacts, dependencies, and build output. A tracked-text signature scan checked selected credential formats and printed file paths only. The backend's persistence and audit test messages came from intentional failure injection and all affected tests passed.

## Code0 contribution review

### 1. Duration validation

`requestInput` and `approvalInput` share `MIN_DURATION_MINUTES` and `MAX_DURATION_MINUTES`, preserving the inclusive integer range of 1–1,440 minutes. The endpoint tests accept both bounds for submission and explicit approval, reject 0 and 1,441 in both inputs, and reject an explicit null approval duration. A direct validator check rejected explicit null for both inputs and accepted omission of the optional approval duration.

The policy-change test submits a 20-minute request and then lowers the resource cap to 10. Default approval and explicit approval at 11 minutes return HTTP 400, leave the request pending, and create no lease. Approval at 10 minutes succeeds and produces an exact 10-minute lease. The diff preserves the authorization and current resource policy checks.

### 2. Expiration boundary

MongoDB evaluated the same `validTimeWindow` predicate used for atomic admission with five fixed instants. The HTTP regression separately checked that reading with the expired fixture returns `403 LEASE_EXPIRED` and leaves `usedCount` at zero.

| MongoDB evaluation time | Matches |
| --- | --- |
| 1 ms before start | 0 |
| Exactly at start | 1 |
| 1 ms before expiration | 1 |
| Exactly at expiration | 0 |
| 1 ms after expiration | 0 |

### 3. Authorization error consistency

`leaseDenialError` now constructs the shared HTTP 403 response from the existing code and message map. The lease service, error strings, authorization branch order, and atomic update were preserved. Protected operations check lease selection and resource policy first. For a matching lease, denial precedence is revocation, expiration, missing lease permission, exhaustion, then a future start. The read-only diagnostic reports terminal state in the order revoked, expired, exhausted, and returns 409 for a non-terminal lease.

Fixtures confirmed the precedence when conditions overlap, including a revoked, expired, exhausted lease without the required permission. The tests also confirmed identical HTTP 403 status and full JSON bodies for unknown and foreign lease IDs on the denial-check endpoint. Denied calls preserved `usedCount` and `lastUsedAt`. The suite verified `RESOURCE_ACCESS_DENIED` and `LEASE_DENIAL_CONFIRMED` with the expected reasons and lease IDs, and zero admissions for the denied fixtures.

## Core behavior and concurrency

| Area | Automated coverage confirmed |
| --- | --- |
| Authentication and roles | Registration, login, JWT validation and expiration, inactive users, rate limits, administrator route restrictions, and cross-user scoping |
| Request lifecycle | Submission, owner cancellation, administrator approval and rejection, current resource caps, and one winner when decisions race |
| Lease enforcement | Time window, quota, permission, ownership, resource identity and policy, manual revocation, and later denials |
| Protected content | MongoDB-backed record reads and configuration updates, field validation before quota is spent, version increments, and persistence |
| Audit and dashboards | Admission, denial, operation and lifecycle events, audit redaction, administrator and developer statistics, personal history, and behavior under simulated audit write failure |

- Twenty simultaneous reads with a five-operation lease produced five HTTP 200 responses and 15 HTTP 403 `LEASE_EXHAUSTED` responses. MongoDB stored `usedCount = 5` and populated `lastUsedAt`. The test verified five admission events, 15 denial events, and five operation completion events.
- Twelve approval calls from two administrators returned the same lease ID and persisted one lease. A retry preserved usage and expiry. Approval racing rejection or cancellation produced one success and one conflict. Retries recovered from simulated lease insertion and request-link failures.
- Two concurrent revocations yielded one success and one conflict. All eight reads started after revocation were denied. Two concurrent updates to different configuration fields both persisted and advanced the version twice.

## Submission readiness

- The Git inventory contains source, tests, both package lockfiles, documentation, and four screenshots. The two environment templates match the local configuration paths. Working `.env` files, `node_modules`, and `frontend/dist` are ignored. The selected credential signatures produced no matches in tracked text. This is a targeted repository check.
- The README startup commands `npm run dev:backend` and `npm run dev:frontend` map to `node --watch src/server.js` and `vite`. The backend production entry point is `npm run start:backend`. Startup commands were checked against the manifests and configuration. Phase 8 verification used the automated HTTP suites and production build. Prior browser evidence is recorded in the [Phase 5 integration report](INTEGRATION_TEST_REPORT.md) and [Phase 6 security review](SECURITY_REVIEW.md).
- The seed script takes local credentials and rejects password placeholders. Its isolated test ran the seeding function twice and confirmed three users (one administrator and two developers), three resources, and seven demo content records. The development seed command was reviewed and the development database was left intact.
- All four [existing screenshots](screenshots) were tracked and had valid PNG headers and dimensions. They are the existing Phase 5 evidence. Phase 8 did not repeat the browser walkthrough or capture screenshots.

## Defects and remaining limitations

The verification found no reproducible product defect requiring a Phase 8 fix. Application source and dependencies are represented by the Phase 7 checkpoint described above.

- Admission uses MongoDB command time. A request admitted before expiry or revocation can still complete later, and a downstream operation failure can consume admitted quota. Resource policy is checked on a separate document and can change after that check.
- Audit writes are best effort. Audit-derived counters can miss events on write failure, and dashboard queries can observe different points in time under concurrent traffic. Large history queries can still require scans.
- An interrupted approval can leave the approved request visible before lease creation or linking completes. The automated suite verified recovery on retry. Concurrent edits to the same configuration field retain the last committed value.
- Production transport and deployment behind a proxy or load balancer remain outside this local verification. The original Code0 conversation evidence is pending Phase 9.
