# AccessLease — Phase 5 Integration Test Report

**Date:** 2026-12-13  
**Environment:** Windows 11, Node.js `v26.13.1`, npm `11.20.0`, MongoDB `v8.3.4` (`127.0.0.1:27017`), Express (`http://localhost:5000`), React + Vite (`http://localhost:5173`).

---

## 1. End-to-End Browser & API Verification Matrix

| Workflow / Scenario | Expected Outcome | Actual Outcome | Status |
|---|---|---|---|
| **Invalid Login** | `401` generic error alert, no token stored | `POST /api/v1/auth/login` returned `401`; UI displayed `"Invalid email or password"` | **PASS** |
| **Developer Login & Role Isolation** | Redirect to `/developer/overview`; no Admin links | Redirected cleanly; only Developer nav links rendered | **PASS** |
| **Pending Request Submission & Cancellation** | Submit `System Logs` request (`PENDING`), then cancel (`CANCELLED`) | `POST /requests` -> `201`; `PATCH /requests/:id/cancel` -> `200`; status updated to `Cancelled` | **PASS** |
| **Admin Login, Stats & Request Approval** | Admin views stats, inspects details, approves `Operational Reports` (`READ`, `30m`, `3 ops`) | `POST /requests/:id/approve` -> `200`; `ACTIVE` lease `6b1ec837cfafe89b53326fac` created | **PASS** |
| **Admin Request Rejection** | Reject `System Logs` request with `reviewNote` | `POST /requests/:id/reject` -> `200`; status updated to `Rejected` | **PASS** |
| **No Auto-Fetch on Workspace Mount** | Opening `/developer/workspace` leaves `usedCount` at `0` | Confirmed `0 / 3 used` (`3 left`) prior to explicit button click | **PASS** |
| **3-Operation Usage Exhaustion (`Operational Reports`)** | 3 reads succeed (`3 -> 2 -> 1 -> 0`); 4th returns `403 LEASE_EXHAUSTED` | 3 reads returned `200 OK` with real reports; MongoDB `usedCount=3`; 4th attempt returned `403 LEASE_EXHAUSTED` | **PASS** |
| **Permission Enforcement (`app-config` `READ`-only)** | `GET` succeeds (`1/3`); `PATCH` denied (`403 PERMISSION_DENIED`) without spending quota | `GET` returned `200 OK`; `PATCH` returned `403 PERMISSION_DENIED`; quota stayed `1 / 3 used` | **PASS** |
| **Configuration Update (`app-config` `READ`+`UPDATE`)** | `PATCH` updates `logLevel` to `WARN` and increments `version` | `PATCH` returned `200 OK`; MongoDB `runtime-settings` persisted `version: 2`, `logLevel: "WARN"` | **PASS** |
| **Admin Lease Revocation** | Revoking active lease blocks subsequent access (`403 LEASE_REVOKED`) | `POST /leases/:id/revoke` -> `200`; subsequent attempt returned `403 LEASE_REVOKED` | **PASS** |
| **Audit Logs & Personal History** | Admin sees global feed; Developer sees personal scoped feed | Verified `/admin/audit-logs` and `/developer/history`; `46` events persisted in `auditlogs` | **PASS** |
| **Time-Based Expiration (`LEASE_EXPIRED`)** | Expired lease rejected at or after `expiresAt` even via direct API | Verified in automated backend suite (`phase3.test.js`); live 1-min wall-clock browser wait **NOT VERIFIED** | **PASS (API/Backend)** / **NOT VERIFIED (Live Browser Wait)** |
| **Simultaneous Multi-Tab Sessions** | Separate tabs do not leak tokens | Verified sequential login/logout isolation in browser; simultaneous dual-tab test **NOT VERIFIED** | **NOT VERIFIED (Dual-Tab)** |
| **Responsive UI (`1920x1080`, `768x1024`, `390x844`) & Themes** | No horizontal overflow; mobile drawer works; Dark & Light themes | Verified `boundingBox()` widths `<= viewport` on all 3 sizes, mobile drawer, Dark & Light themes | **PASS** |

---

## 2. Database Persistence Verification (`accesslease`)

Direct `mongosh` inspection after browser E2E flows:
- `accessrequests`: `PENDING`, `APPROVED`, `REJECTED`, and `CANCELLED` records persisted.
- `accessleases`:
  - `6b1ec837cfafe89b53326fac` (`operational-reports`): `usedCount: 3`, `maxUsage: 3`, `revokedAt: null`.
  - `6b1ec91ecfafe89b53326fad` (`app-config` `READ`-only): `usedCount: 1`, `maxUsage: 3`, `revokedAt` populated.
  - `6b1eca19cfafe89b53326fae` (`app-config` `READ`+`UPDATE`): `usedCount: 2`, `maxUsage: 3`, `revokedAt: null`.
- `resourcecontents`: `runtime-settings` persisted `version: 2`, `payload.logLevel: "WARN"`.
- `auditlogs`: `46` append-only audit documents recorded.

---

## 3. Defects Discovered & Fixes Implemented

### Defect 1: `ProtectedWorkspacePage` Denial-Test Routing on Exhausted `READ`-Only Leases
- **Symptom:** On an exhausted `Operational Reports` lease (`!isActive && !hasUpdate`), clicking the denial-test button sent `PATCH /api/v1/protected/app-config` instead of `GET /api/v1/protected/operational-reports`, returning `403 INVALID_LEASE` instead of `403 LEASE_EXHAUSTED`.
- **Root Cause:** `executeDeniedTest` and the button label checked `!hasUpdate` before `!isActive`.
- **Fix:** Extracted `getDeniedTestConfig()` in `frontend/src/utils/workspaceHelpers.js` and updated `ProtectedWorkspacePage.jsx` to evaluate `!isActive` first (targeting `GET /protected/<resourceKey>` on inactive leases) and return `null` when `isActive && hasUpdate` so active `UPDATE`-capable leases can never accidentally trigger a configuration mutation.
- **Verification:** Re-tested in live browser (`HTTP 403 — LEASE_EXHAUSTED`) and added a unit regression test in `frontend/tests/frontend.test.js`.

---

## 4. Automated Test & Build Results

- **Backend (`npm --prefix backend test`):** `33/33` passed (`0` failed, `0` skipped) across `6` suites.
- **Frontend (`npm --prefix frontend test`):** `4/4` passed (`0` failed, `0` skipped) across `1` suite.
- **Frontend Production Build (`npm --prefix frontend run build`):** Passed cleanly (`vite build`).

---

## 5. Captured Browser Screenshots

- `docs/screenshots/01-developer-requests-light.png`
- `docs/screenshots/02-login-after-admin-e2e.png`
- `docs/screenshots/03-revoked-lease-denial-dark.png`
- `docs/screenshots/04-app-config-update-light.png`
