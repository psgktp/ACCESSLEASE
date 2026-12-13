# AccessLease — Security Design

## 1. Threat Model & Trust Boundaries

The frontend is an **untrusted client**. The backend never trusts:
- User identity, role, or ownership supplied in request bodies or query parameters.
- Client-side clocks for lease expiry.
- Client-side operation counters or permission flags.
- Stored/cached lease status strings without re-evaluating server-side time and quota.

## 2. Authentication & Session Security

- **Password Hashing**: `bcryptjs` with a cost factor (salt rounds) of `10`–`12`. Plaintext passwords are never stored, logged, or returned in API responses (`select: false` on `passwordHash`).
- **JWT Authentication**:
  - Signed with `HS256` using `JWT_SECRET` from environment variables (minimum 32 random characters in production).
  - Short-lived expiration (`JWT_EXPIRES_IN`, default `1h`).
  - Payload contains minimal claims: `sub` (`userId`) and `role`.
  - Middleware re-fetches or validates user active status from MongoDB so deactivated accounts cannot continue using old tokens.
- **Rate Limiting**:
  - Auth endpoints (`/api/v1/auth/login`, `/api/v1/auth/register`) protected with `express-rate-limit` to mitigate brute-force and credential stuffing attacks.

## 3. Authorization & Privilege Separation

- **Role-Based Access Control (RBAC)**:
  - `requireRole('ADMIN')` protects user listing, request approval/rejection, lease revocation, audit log viewing, and system-wide analytics.
  - `requireRole('DEVELOPER')` (or authenticated user) governs request submission and personal views.
- **Ownership Verification**:
  - Developers can only view/cancel their own requests and view/use their own leases.
  - Protected resource operations verify `lease.userId === req.user._id`.
- **Self-Approval Prevention**:
  - Even if an account holds `ADMIN` privileges, the approval service explicitly rejects any attempt where `request.userId.equals(reviewerId)` (`403 FORBIDDEN`).
- **Resource-Specific & Permission-Specific Enforcement**:
  - Requested operation (`READ` or `UPDATE`) must be included in **both** `lease.permissions` and `resource.allowedPermissions`.

## 4. Atomic Lease Enforcement

To prevent race conditions (e.g., two parallel requests both seeing `usedCount = 4` when `maxUsage = 5`):

```js
const now = new Date();
const admittedLease = await AccessLease.findOneAndUpdate(
  {
    _id: leaseId,
    userId: req.user._id,
    resourceId: resource._id,
    revokedAt: null,
    expiresAt: { $gt: now },
    permissions: requiredPermission,
    $expr: { $lt: ['$usedCount', '$maxUsage'] },
  },
  {
    $inc: { usedCount: 1 },
    $set: { lastUsedAt: now },
  },
  { new: true }
);
```

- Because MongoDB executes single-document `findOneAndUpdate` atomically, at most `maxUsage` concurrent requests can ever be admitted.
- If `admittedLease` is `null`, the backend performs a read-only diagnostic lookup to log the exact denial reason (`REVOKED`, `EXPIRED`, `EXHAUSTED`, `PERMISSION_DENIED`, `OWNERSHIP_MISMATCH`, or `NOT_FOUND`) and returns `403` or `404`.

## 5. Input Validation, CORS & Error Handling

- **Input Validation**: All request bodies, route params (ObjectId format), and query filters are validated before reaching controllers. Unknown fields are ignored/stripped.
- **CORS**: Restricted to `config.corsOrigin` (`http://localhost:5173` in development) rather than wildcard `*`.
- **Centralized Error Handling**: Operational errors return structured JSON `{ success: false, error: { code, message } }`. Stack traces are never exposed in production.

## 6. Audit Logging Without Secrets

Every security-relevant action writes an `AuditLog` entry:
- Login success / failure (records email/IP, never password or token).
- Access request created / cancelled / approved / rejected.
- Lease revoked.
- Protected resource operation admitted or denied (with denial reason).

Secrets (`password`, `passwordHash`, `JWT_SECRET`, `Authorization` headers) are strictly excluded from `AuditLog.metadata` and server logs via recursive key sanitization in `auditService.js`.

### Audit-Write Failure Handling
- `recordAuditEvent()` catches persistence errors, logs a structured diagnostic message to `stderr` (`[AuditLog] Failed to record audit event`), and returns `null` rather than throwing internal database errors to the client or crashing the primary request.
- Audit records are append-only in the API surface: no `PATCH`, `PUT`, or `DELETE` endpoints are exposed for `auditlogs`. (Note: MongoDB collection-level permissions in local dev do not enforce cryptographic immutability.)
