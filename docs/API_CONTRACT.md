# AccessLease — REST API Contract

Base URL: `/api/v1`

## Response Envelope

**Success**:
```json
{
  "success": true,
  "message": "Human-readable summary",
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 42 }
}
```

**Error**:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error description",
    "details": []
  }
}
```

---

## 1. Health Check

### `GET /api/v1/health`
- **Auth**: Public
- **200 OK** (DB connected) / **503 Service Unavailable** (DB disconnected)
```json
{
  "success": true,
  "message": "AccessLease API is healthy",
  "data": {
    "service": "accesslease-backend",
    "status": "UP",
    "timestamp": "2026-12-13T12:50:00.000Z",
    "uptimeSeconds": 12,
    "database": {
      "status": "connected",
      "readyState": 1
    }
  }
}
```

---

## 2. Authentication

### `POST /api/v1/auth/register`
- **Auth**: Public (rate-limited)
- **Body**: `{ "name": "Aarav Nair", "email": "aarav@example.com", "password": "StrongPassword123!" }`
- **Note**: The server assigns `DEVELOPER`. A client-supplied `role` returns `403 FORBIDDEN`. New passwords must contain at least eight characters and fit within 72 UTF-8 bytes.
- **201 Created**: `{ "success": true, "message": "User registered", "data": { "user": { "id", "name", "email", "role" }, "token": "<jwt>" } }`
- **400 / 409 / 429**: Validation error, duplicate email, or rate limit exceeded.

### `POST /api/v1/auth/login`
- **Auth**: Public (rate-limited)
- **Body**: `{ "email": "aarav@example.com", "password": "StrongPassword123!" }`
- **200 OK**: `{ "success": true, "message": "Login successful", "data": { "user": { "id", "name", "email", "role" }, "token": "<jwt>" } }`
- **400 / 401 / 429** for invalid input, invalid credentials, or the authentication rate limit. Passwords must fit within 72 UTF-8 bytes.

### `GET /api/v1/auth/me`
- **Auth**: Bearer JWT (`ADMIN`, `DEVELOPER`)
- **200 OK**: `{ "success": true, "message": "Authenticated user", "data": { "id", "name", "email", "role", "isActive" } }`
- **401 Unauthorized**

---

## 3. Users

### `GET /api/v1/users`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Query**: `?role=DEVELOPER&isActive=true&page=1&limit=20`
- **200 OK**: Paginated list of users (`passwordHash` excluded).
- **401 / 403**

### `GET /api/v1/users/:id`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **200 OK**: Single user metadata (`passwordHash` excluded).
- **400 / 401 / 403 / 404**

### `PATCH /api/v1/users/:id/status`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Body**: `{ "isActive": false }` (`role` modifications are rejected with `403 FORBIDDEN`; self-deactivation is rejected with `400 VALIDATION_ERROR`).
- **200 OK**: Updated user metadata.
- **400 / 401 / 403 / 404**

---

## 4. Protected Resources

### `GET /api/v1/resources`
- **Auth**: Bearer JWT (`ADMIN`, `DEVELOPER`)
- **Behavior**: `ADMIN` sees all resources (active and inactive); `DEVELOPER` sees only active resources (`isActive: true`). Returns metadata only, never `ResourceContent`.
- **200 OK**: Array of resource metadata objects.

### `GET /api/v1/resources/:id`
- **Auth**: Bearer JWT (`ADMIN`, `DEVELOPER`)
- **Behavior**: `DEVELOPER` receives `404` for inactive resources. Metadata only.
- **200 OK** / **400 / 404**

### `POST /api/v1/resources`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Body**: `{ "key": "system-logs", "name": "System Logs", "description": "...", "allowedPermissions": ["READ"], "maxDurationMinutes": 60, "maxUsageLimit": 25, "isActive": true }`
- **201 Created** / **400 / 401 / 403 / 409**

### `PATCH /api/v1/resources/:id`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Body** (explicit allowlist): `{ "name", "description", "allowedPermissions", "maxDurationMinutes", "maxUsageLimit", "isActive" }`
- **200 OK** / **400 / 401 / 403 / 404**

---

## 5. Access requests

All paths below are relative to `/api/v1` and require a Bearer JWT. Request, lease, and audit lists default to `page=1&limit=20`. The maximum page is 10,000 and the maximum limit is 100. List responses return an array in `data` with `meta.page`, `meta.limit`, and `meta.total`. Results are newest first. Send identifiers as 24-character hex strings. Unknown fields and filters on these endpoints return `400`.

| Method and path | Access and behavior | Success |
|---|---|---|
| `POST /requests` | Any authenticated user. The requester is taken from the JWT session. | `201`, request with `PENDING` status |
| `GET /requests` | Developers see their own requests. Admins see all. Filters include `status` and `resourceId`, plus `userId` for admins. | `200`, paginated requests |
| `GET /requests/:id` | Owner or admin. | `200`, request details |
| `PATCH /requests/:id/cancel` | Owner only. Send no body or `{}`. | `200`, request with `CANCELLED` status |
| `POST /requests/:id/approve` | Admin only, with self-approval prohibited. | `200`, `data.request` and `data.lease` |
| `POST /requests/:id/reject` | Admin only. Send `{"reviewNote":"Insufficient justification."}`. | `200`, request with `REJECTED` status |

Example submission body:

```json
{
  "resourceId": "675c20000000000000000003",
  "requestedPermissions": ["READ", "UPDATE"],
  "requestedDurationMinutes": 30,
  "requestedMaxUsage": 5,
  "reason": "Verify the fictional runtime configuration before release."
}
```

Example approval body:

```json
{
  "approvedPermissions": ["READ"],
  "approvedDurationMinutes": 15,
  "approvedMaxUsage": 3,
  "reviewNote": "Approved for read-only verification."
}
```

Omitted approval fields default to the request terms until a decision is recorded. Permissions must be a nonempty array of distinct `READ` or `UPDATE` values. Duration and usage must be positive JSON integers within both the request, where applicable, and the active resource policy. Reasons must have 10–500 trimmed characters. Review notes have a 500-character maximum and are required for rejection.

Request records use `_id`, `userId`, `resourceId`, the submitted fields, `status`, `reviewedBy`, `reviewedAt`, `reviewNote`, `approvedTerms`, `leaseId`, and timestamps. `approvedTerms` contains `permissions`, `durationMinutes`, and `maxUsage`. An approved request can temporarily have a null `leaseId`. An administrator can retry with an empty body or the same explicit terms. A retry returns the same lease and preserves its expiry, usage, and revocation. A retry with different terms returns `409 REQUEST_CONFLICT`. A different terminal decision also returns `409`. A private record outside the caller's scope appears as `404 NOT_FOUND`.

## 6. Access leases

| Method and path | Access and behavior |
|---|---|
| `GET /leases` | Developers see their own leases. Admins see all and may filter by `userId`. Both may filter by `resourceId`. |
| `GET /leases/:id` | Owner or admin. A missing or out-of-scope lease returns `404`. |
| `POST /leases/:id/revoke` | Admin only. Send `{"reason":"Verification complete."}` with 1–500 trimmed characters. A repeated revocation returns `409 LEASE_ALREADY_REVOKED`. |

Use `effectiveState=ACTIVE` for active leases or `history=true` for revoked, expired, and exhausted leases. Any one effective state can be used as a filter. Precedence is `REVOKED`, `EXPIRED`, `EXHAUSTED`, `SCHEDULED`, `UNAVAILABLE`, then `ACTIVE`. An unavailable lease has a missing or inactive resource or has no permissions left in the resource policy.

Example lease response excerpt:

```json
{
  "_id": "675c40000000000000000020",
  "resourceId": "675c20000000000000000003",
  "resource": {
    "id": "675c20000000000000000003",
    "key": "app-config",
    "name": "Application Configuration",
    "isActive": true,
    "allowedPermissions": ["READ", "UPDATE"]
  },
  "permissions": ["READ"],
  "startsAt": "2026-12-13T10:15:00.000Z",
  "expiresAt": "2026-12-13T10:30:00.000Z",
  "maxUsage": 3,
  "usedCount": 1,
  "remainingUsage": 2,
  "remainingSeconds": 600,
  "effectiveState": "ACTIVE",
  "revokedAt": null,
  "revokedBy": null,
  "revocationReason": null
}
```

Responses also include request, owner, and granting administrator IDs, timestamps, and `lastUsedAt`. Remaining seconds and usage describe the remaining time and quota even when another condition blocks access.

## 7. Protected resource operations

| Method and path | Server-required permission | Result in `data` |
|---|---|---|
| `GET /protected/system-logs` | `READ` | `records` and `lease` |
| `GET /protected/operational-reports` | `READ` | `records` and `lease` |
| `GET /protected/app-config` | `READ` | `records` and `lease` |
| `PATCH /protected/app-config` | `UPDATE` | `record` and `lease` |

Send the selected lease through `x-lease-id`. The existing contract also permits `?leaseId=<id>`. If both are supplied they must identify the same lease. Every role must use its own lease. Each read of a record set consumes one operation. `HEAD` returns `405` without consuming a use.

Example configuration update body:

```json
{
  "recordKey": "runtime-settings",
  "payload": {
    "maintenanceMode": true,
    "logLevel": "WARN",
    "maxRequestLimit": 150
  }
}
```

Omit `recordKey` to update `runtime-settings`. The other supported key is `feature-flags`. Both permit boolean `maintenanceMode`, `logLevel` in `DEBUG|INFO|WARN|ERROR`, and integer `maxRequestLimit` from 1 to 10,000. Only `feature-flags` permits boolean `enableStrictAuditView`. A patch updates the supplied fields, increments `version`, and sets `updatedBy` and `updatedAt`.

Example response excerpt:

```json
{
  "success": true,
  "message": "OK",
  "data": {
    "records": [{
      "recordKey": "report-q4-reliability",
      "title": "Q4 Platform Reliability Summary",
      "payload": {"status": "PUBLISHED"},
      "version": 1
    }],
    "lease": {
      "id": "675c40000000000000000020",
      "remainingUsage": 2,
      "expiresAt": "2026-12-13T10:30:00.000Z"
    }
  }
}
```

The returned quota is the snapshot immediately after that request's admission. Configuration validation runs before admission. If the admitted operation later fails, including when a known configuration record is missing, its usage remains spent.

| Status | Machine-readable code and meaning |
|---|---|
| `400` | `VALIDATION_ERROR` for an invalid configuration body |
| `401` | `UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, or `ACCOUNT_INACTIVE` |
| `403` | `LEASE_REQUIRED` when no ID is provided |
| `403` | `INVALID_LEASE` for invalid or conflicting IDs, unknown leases, wrong owners, or wrong resources |
| `403` | `RESOURCE_UNAVAILABLE` for a missing or inactive resource |
| `403` | `PERMISSION_DENIED`, `LEASE_NOT_STARTED`, `LEASE_EXPIRED`, `LEASE_REVOKED`, or `LEASE_EXHAUSTED` |
| `404` | `NOT_FOUND` for an unknown route or a missing configuration record after admission |
| `500` | `INTERNAL_ERROR` for an unexpected server error |

### Terminal lease diagnostic

`GET /protected/system-logs/denial-check`, `GET /protected/operational-reports/denial-check`, and `GET /protected/app-config/denial-check` use the same bearer and lease selectors. The server checks ownership and matches the lease to the resource fixed by that route. Expired, exhausted, and revoked leases return the corresponding `403` reason and record a `LEASE_DENIAL_CONFIRMED` event. A scoped lease outside those three states returns `409 LEASE_NOT_TERMINAL`. The diagnostic reads lease state only and consumes zero quota.

## 8. Audit logs

`GET /audit-logs` returns a paginated list. Administrators see all recorded events. Developers see only events attributed to their own authenticated account or targeted to that account by the authentication service's failed-login audit. Events performed by another authenticated actor, including an admin approving a developer's request, appear in the administrator feed. Developers can see the decision and grant through their own request and lease APIs.

Filters include `action`, `outcome=SUCCESS|DENIED|FAILURE`, `resourceId`, and `leaseId`. Administrators can also use `actorId`. For example, `GET /audit-logs?action=RESOURCE_ACCESS_DENIED&limit=20` returns matching denials. An exhausted lease denial has `reason: "LEASE_EXHAUSTED"`.

## 9. Dashboard

`GET /dashboard/stats` uses the caller's database-backed role.

- Admin data includes `totalUsers`, `activeResources`, `pendingRequests`, `activeLeases`, `expiredLeases`, `exhaustedLeases`, `revokedLeases`, `scheduledLeases`, `unavailableLeases`, `admittedOperations`, `deniedAttempts`, `deniedAttempts24h`, `usageByResource`, and `recentActivity`.
- Developer data includes `availableResources`, `myPendingRequests`, `myActiveLeases`, `myRemainingOperations` across active personal leases, `myTotalOperations`, `myDeniedAttempts`, and `personalAccessHistory`.

Admission totals come from lease counters. Denial counts and activity come from recorded audit events. `usageByResource` contains up to 100 objects with `resourceId` and `admittedOperations`. Activity arrays contain up to 10 entries. Use the catalog to retrieve resource metadata.
