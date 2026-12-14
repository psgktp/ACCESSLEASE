# AccessLease — Code0 Development Log (Phase 7)

This document records the mandatory **Frigga Code0** (`CodeZero`) development activities completed during **Phase 7** of the AccessLease project.

- **Tooling & Provider**: Frigga Code0 (VS Code extension interface) configured with **Codex** as the AI provider.
- **Original Conversation Evidence**: [docs/evidence/CODE0_CONVERSATION.txt](evidence/CODE0_CONVERSATION.txt) (preserved verbatim).
- **Phase 7 Git Checkpoint**: `98f5cfc` (`Phase 7: Preserve Code0 duration and lease denial changes`).
- **Phase 8 Independent Verification Checkpoint**: `4336591` (`Phase 8: Record independent verification and regression results`).

> [!NOTE]
> **Attribution & Verification Separation**
> To maintain accurate engineering provenance, this log explicitly separates:
> 1. **Results reported by Code0** during the VS Code session.
> 2. **Actions personally executed by the developer** (such as starting the local MongoDB service and confirming the suite locally).
> 3. **Independent verification assisted by Codex** during Phase 8 (`4336591`), documented in [TEST_REPORT.md](TEST_REPORT.md).

---

## Activity 1 — Access Duration Validation

**Files Reviewed / Modified:**
- `backend/src/validators/accessValidators.js` (modified)
- `backend/tests/core.test.js` (modified)

### Actual Prompts
1. **Analysis prompt:**
   > Review the accessValidators.js file, mainly the requestInput and approvalInput functions.
   > Check whether the access duration validation is properly handling all the following conditions:
   > i) Zero, negative values and Decimal values
   > ii) Invalid data types
   > iii) Minimum and maximum duration limits
   > iv) Duration exceeding the resource policy limit
   > v) Approved duration exceeding the requested duration
   > Also check if we have missed any edge cases or if there is any unnecessary duplication in the validation logic. Suggest improvements if required without affecting the existing functionality and security. First analyze the code and explain your findings before making any changes.
2. **Implementation prompt:**
   > ok proceed with the improvements you suggested.
   > 1. Add the duration-specific regression test where the resource policy limit is reduced after the request submission.
   > 2. Add the minimum and maximum duration boundary tests and explicit null validation during approval.
   > 3. Use named constants for the minimum and maximum duration instead of repeating the values.
   > Keep the existing validation and authorization logic unchanged. After making the changes run the relevant tests and tell me the results, what files are modified and how these changes improve the existing code.

### Purpose
Verify that `requestInput` and `approvalInput` enforce integer-only duration bounds (`1–1440` minutes), reject invalid types and out-of-range values, respect dynamic resource policy caps, and prevent approvals from exceeding the originally requested duration.

### Code0 Findings
- Both `requestInput` and `approvalInput` already reused the shared `integer()` helper (`backend/src/utils/apiInputs.js`), rejecting `0`, `-0`, negative numbers, decimals (e.g., `1.5`), numeric strings, `null`, booleans, arrays, and objects.
- `requestInput` requires `requestedDurationMinutes`; `approvalInput` allows `approvedDurationMinutes` to be omitted (defaulting to the requested duration in the service), while rejecting an explicit `null`.
- Both validators repeated literal `1` and `1440` bounds.
- Existing tests lacked explicit minimum/maximum boundary cases (`1`, `1440`, `0`, `1441`), explicit `null` approval duration coverage, and a duration-specific regression test where a resource's `maxDurationMinutes` is reduced between request submission and administrator approval.
- *Temporary exploratory check*: Code0 ran **48 direct assertions** against `requestInput` and `approvalInput` in-session to verify edge cases. *(These 48 temporary assertions are not counted as permanent automated tests in the repository suite.)*

### Accepted Suggestions & Actual Modifications
- **`backend/src/validators/accessValidators.js`**: Extracted shared constants `MIN_DURATION_MINUTES = 1` and `MAX_DURATION_MINUTES = 1440` and applied them in both `requestInput` and `approvalInput`.
- **`backend/tests/core.test.js`**:
  - Added endpoint boundary tests accepting `1` and `1440` minutes and rejecting `0`, `1441`, and explicit `null` on approval.
  - Added a duration policy-reduction regression test: a developer submits a 20-minute request, an administrator lowers the resource cap to 10 minutes, and both omitted-duration approval and explicit 11-minute approval fail with HTTP `400` without creating a lease, while explicit 10-minute approval succeeds with an exact 10-minute lease.
- Existing authorization logic and service-layer policy checks were preserved unchanged.

### Verification Method & Outcome
1. **Reported by Code0**: The 48 temporary direct validator assertions and mocked service checks passed, and `git diff --check` passed. However, the full backend test run **failed to complete database-backed tests** (3 passed, 40 cancelled) because MongoDB was not running on `127.0.0.1:27017` at that moment.
2. **Developer action**: The developer started the local MongoDB service and verified the backend test suite locally (**43 backend tests passed**).
3. **Independent Phase 8 verification (`4336591`)**: Codex re-verified `MIN_DURATION_MINUTES` / `MAX_DURATION_MINUTES`, explicit `null` handling in `requestInput` and `approvalInput`, and the full HTTP integration tests against isolated MongoDB storage.

### Remaining Limitations
- JSON numbers such as `1.0` and `1e0` parse to the integer `1` in JavaScript and are accepted as 1 minute.
- Approval reads the current resource policy snapshot before recording the decision; a concurrent resource policy edit can race that read, and a later cap reduction does not retroactively shorten an already-issued lease.

---

## Activity 2 — Lease Expiration Boundary Testing

**Files Reviewed / Modified:**
- `backend/src/services/leaseService.js` (reviewed only; unmodified)
- `backend/tests/core.test.js` (modified)

### Actual Prompts
1. **Analysis prompt:**
   > Review the leaseService.js file, mainly the validTimeWindow function.
   > Check how the lease time validation handles the following conditions:
   > i) Access before the lease starting time
   > ii) Access exactly at the starting time
   > iii) Access immediately before expiration
   > iv) Access exactly at the expiration time
   > v) Access after expiration
   > Check whether the existing test cases cover all these boundary conditions. If any test cases are missing, suggest the required test cases without using unnecessary waiting time or changing the existing authorization logic. First analyze and explain your findings before making any changes.
2. **Implementation prompt:**
   > ok proceed with the suggested improvement.
   > Extend the existing test to cover all five boundary conditions using fixed timestamps, including 1 ms before the starting time and 1 ms before and after the expiration time.
   > Verify that only the exact starting time and immediately before expiration are accepted.
   > No need to change the existing authorization logic or use waiting time.
   > MongoDB is running now. Run the relevant tests after making the changes and tell me the results and files modified.

### Purpose
Ensure deterministic test coverage of the half-open time window `startsAt <= now < expiresAt` evaluated by MongoDB (`$$NOW`) in `validTimeWindow` and `consumeUsage`, without relying on brittle wall-clock sleeps.

### Code0 Findings
- `validTimeWindow` in `backend/src/services/leaseService.js` enforces `{ $lte: ['$startsAt', now] }` and `{ $gt: ['$expiresAt', now] }`.
- Existing tests covered future leases (`LEASE_NOT_STARTED`), exact `startsAt`, exact `expiresAt`, and expired leases (`LEASE_EXPIRED`), but did **not** explicitly test `expiresAt - 1 ms` (the last valid millisecond before expiration) or `expiresAt + 1 ms` in a single deterministic boundary table.

### Accepted Suggestions & Actual Modifications
- **`backend/src/services/leaseService.js`**: No changes required; authorization logic preserved.
- **`backend/tests/core.test.js`**: Extended the MongoDB aggregation test to evaluate `validTimeWindow` against one lease with fixed timestamps across all five instants:
  1. `startsAt - 1 ms` → `0` matches (denied)
  2. `startsAt` → `1` match (admitted)
  3. `expiresAt - 1 ms` → `1` match (admitted)
  4. `expiresAt` → `0` matches (denied)
  5. `expiresAt + 1 ms` → `0` matches (denied)
  - Confirmed no sleeps or clock mocks were used, and verified that an HTTP read against the expired lease returns `403 LEASE_EXPIRED` with `usedCount` remaining `0`.

### Verification Method & Outcome
1. **Reported by Code0**: `npm.cmd run test:backend` passed **43 backend tests** (including Activity 1 and Activity 2 changes), and `git diff --check` passed.
2. **Independent Phase 8 verification (`4336591`)**: Codex re-ran the MongoDB-backed suite and confirmed all five fixed-timestamp evaluations (`0, 1, 1, 0, 0`) and zero quota consumption after expiration.

---

## Activity 3 — Authorization Error Handling & Denial Precedence

**Files Reviewed / Modified:**
- `backend/src/middleware/requireLease.js` (modified)
- `backend/tests/core.test.js` (modified)

### Actual Prompts
1. **Analysis prompt:**
   > Review the requireLease.js file, mainly the DENIALS, requireLease and checkTerminalDenial functions.
   > Check whether the authorization error messages and HTTP status codes are properly handled for the following conditions:
   > i) Expired lease
   > ii) Exhausted usage limit
   > iii) Revoked lease
   > iv) Invalid lease
   > v) Insufficient permission
   > vi) Lease starting time not reached
   > vii) Access using another user's lease
   > Also check what happens when a lease satisfies multiple denial conditions at the same time. Check if there is any inconsistency, unnecessary duplication or sensitive information exposed through the error messages. Suggest improvements if required without affecting the existing authorization logic, security and atomic usage enforcement. First analyze and explain your findings before making any changes.
2. **Implementation prompt:**
   > ok proceed with the improvements you suggested.
   > 1. Add regression tests for overlapping denial conditions and verify the existing denial precedence.
   > 2. Compare the full response for unknown and another user's lease in the denial-check endpoint.
   > 3. Verify that denied operations do not consume any usage.
   > 4. Use a small shared helper to reduce the repeated error construction if required.
   > Keep the existing authorization logic, denial precedence, audit events and atomic usage enforcement unchanged. Run the relevant tests after making the changes and tell me the results and files modified.

### Purpose
Verify denial status codes, fixed error messages, non-disclosure of foreign lease details, overlapping denial precedence, and zero quota consumption on denied requests.

### Code0 Findings
- All seven denial conditions map to deterministic HTTP `403` responses with fixed messages in `DENIALS` (`requireLease.js`), revealing no lease IDs, owner identities, timestamps, revocation reasons, or usage counts.
- `checkTerminalDenial` returns `403` for terminal states (`REVOKED`, `EXPIRED`, `EXHAUSTED`) and `409 LEASE_NOT_TERMINAL` when an owned lease is not in one of those three states.
- When multiple conditions apply to an owned lease on a protected operation, denial precedence is:
  `revoked` → `expired` → `insufficient lease permission` → `exhausted` → `start time in the future`.
- Minor repetition existed in `new AppError(403, code, DENIALS[code])`.
- Existing tests lacked explicit coverage for overlapping denial combinations and full-body equivalence between unknown and foreign lease IDs on `/denial-check`.

### Accepted Suggestions & Actual Modifications
- **`backend/src/middleware/requireLease.js`**: Added a small shared helper `leaseDenialError(code)` returning `new AppError(403, code, DENIALS[code])`, keeping all codes, messages, denial precedence, audit events, and atomic enforcement unchanged.
- **`backend/tests/core.test.js`**:
  - Added regression tests verifying overlapping denial precedence (including a lease that is simultaneously revoked, expired, exhausted, and missing the required permission).
  - Added a full HTTP status and JSON body equality check comparing an unknown lease ID and another user's lease ID on `/denial-check`.
  - Verified that denied operations leave `usedCount` and `lastUsedAt` unchanged and emit `RESOURCE_ACCESS_DENIED` / `LEASE_DENIAL_CONFIRMED` audit events.

### Verification Method & Outcome
1. **Reported by Code0**: `npm.cmd run test:backend` passed **45 backend tests** against local MongoDB, and `git diff --check` passed.
2. **Independent Phase 8 verification (`4336591`)**: Codex reviewed the diff against `5bd5e7b`, preserved the three modified files in commit `98f5cfc`, and independently ran all **45 backend tests** across 6 suites (0 failed, 0 cancelled, 0 skipped) plus **7 frontend tests** (52 total passing tests).

### Remaining Limitations
- Near a time boundary, `requireLease`'s diagnostic follow-up read after `consumeUsage` declines admission can observe a slightly later timestamp than MongoDB's atomic `$$NOW` admission check.
- Protected routes check resource availability before lease ownership, which discloses whether the route's resource is active without disclosing any information about the supplied lease ID.
