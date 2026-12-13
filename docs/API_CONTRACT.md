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
      "readyState": 1,
      "database": "accesslease",
      "host": "127.0.0.1",
      "port": 27017
    }
  }
}
```

---

## 2. Authentication

### `POST /api/v1/auth/register`
- **Auth**: Public (rate-limited)
- **Body**: `{ "name": "Aarav Nair", "email": "aarav@example.com", "password": "StrongPassword123!" }`
- **Note**: Role is always assigned server-side as `DEVELOPER`; client-supplied `role` is ignored.
- **201 Created**: `{ "success": true, "message": "User registered", "data": { "user": { "id", "name", "email", "role" }, "token": "<jwt>" } }`
- **400 / 409 / 429**: Validation error, duplicate email, or rate limit exceeded.

### `POST /api/v1/auth/login`
- **Auth**: Public (rate-limited)
- **Body**: `{ "email": "aarav@example.com", "password": "StrongPassword123!" }`
- **200 OK**: `{ "success": true, "message": "Login successful", "data": { "user": { "id", "name", "email", "role" }, "token": "<jwt>" } }`
- **401 Unauthorized / 429 Too Many Requests**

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

## 5. Access Requests

### `POST /api/v1/requests`
- **Auth**: Bearer JWT (`DEVELOPER`, `ADMIN`)
- **Body**:
```json
{
  "resourceId": "675c20000000000000000003",
  "requestedPermissions": ["READ"],
  "requestedDurationMinutes": 30,
  "requestedMaxUsage": 5,
  "reason": "Need read access to verify maintenance mode configuration."
}
```
- **201 Created**: Created `AccessRequest` (`status: "PENDING"`).
- **400 Bad Request / 404 Not Found**

### `GET /api/v1/requests`
- **Auth**: Bearer JWT
- **Behavior**: `ADMIN` sees all requests (filterable by `status`, `userId`, `resourceId`); `DEVELOPER` sees only their own requests.
- **200 OK**: Paginated list of requests.

### `PATCH /api/v1/requests/:id/cancel`
- **Auth**: Bearer JWT (Owner only)
- **200 OK**: Updates `PENDING` request to `CANCELLED`.
- **403 Forbidden / 409 Conflict** (if not `PENDING`).

### `POST /api/v1/requests/:id/approve`
- **Auth**: Bearer JWT | **Role**: `ADMIN` (Self-approval strictly forbidden -> `403`)
- **Body** (optional overrides):
```json
{
  "approvedPermissions": ["READ"],
  "approvedDurationMinutes": 30,
  "approvedMaxUsage": 5,
  "reviewNote": "Approved for read-only inspection."
}
```
- **200 OK**: `{ "success": true, "message": "Request approved and lease granted", "data": { "request": {}, "lease": {} } }`
- **400 / 403 / 404 / 409**

### `POST /api/v1/requests/:id/reject`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Body**: `{ "reviewNote": "Insufficient justification." }`
- **200 OK**: Request marked `REJECTED`.
- **400 / 403 / 404 / 409**

---

## 6. Access Leases

### `GET /api/v1/leases`
- **Auth**: Bearer JWT
- **Query**: `?effectiveState=ACTIVE|EXPIRED|EXHAUSTED|REVOKED&resourceId=...`
- **Behavior**: `ADMIN` sees all leases; `DEVELOPER` sees only their own leases. Each returned lease includes server-computed `effectiveState`, `remainingSeconds`, and `remainingUsage`.
- **200 OK**

### `GET /api/v1/leases/:id`
- **Auth**: Bearer JWT (`ADMIN` or lease owner)
- **200 OK** / **403** / **404**

### `POST /api/v1/leases/:id/revoke`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Body**: `{ "reason": "Incident resolved early; revoking access." }`
- **200 OK**: Sets `revokedAt`, `revokedBy`, `revocationReason`.
- **400 / 403 / 404 / 409** (already revoked).

---

## 7. Protected Resource Operations (Enforcement Engine)

### `GET /api/v1/protected/:resourceKey/records`
- **Auth**: Bearer JWT (Lease owner)
- **Headers**: `x-lease-id: <leaseId>` (or query `?leaseId=<leaseId>`)
- **Enforcement**: Verifies lease ownership, `revokedAt === null`, `expiresAt > now`, `READ` permission, and atomically increments `usedCount` (`usedCount < maxUsage`).
- **200 OK**: Returns `resourcecontents` records + updated lease quota (`remainingUsage`, `expiresAt`).
- **403 Forbidden**: `LEASE_EXPIRED`, `LEASE_EXHAUSTED`, `LEASE_REVOKED`, `PERMISSION_DENIED`, or `OWNERSHIP_MISMATCH`.
- **404 Not Found**: Unknown resource or lease.

### `PATCH /api/v1/protected/app-config/records/:recordKey`
- **Auth**: Bearer JWT (Lease owner)
- **Headers**: `x-lease-id: <leaseId>`
- **Body**: `{ "payload": { "enabled": true, "bannerMessage": "Maintenance active" } }`
- **Enforcement**: Same atomic lease check requiring `UPDATE` permission.
- **200 OK**: Updated `resourcecontents` record + updated lease quota.
- **400 / 403 / 404**

---

## 8. Audit Logs

### `GET /api/v1/audit-logs`
- **Auth**: Bearer JWT | **Role**: `ADMIN`
- **Query**: `?action=...&outcome=SUCCESS|DENIED|FAILURE&actorId=...&page=1&limit=50`
- **200 OK**: Paginated audit log entries.
- **401 / 403**

---

## 9. Dashboard & Analytics

### `GET /api/v1/dashboard/stats`
- **Auth**: Bearer JWT
- **Behavior**:
  - `ADMIN`: Global counts (`activeLeases`, `pendingRequests`, `totalUsers`, `deniedAttempts24h`, `usageByResource`).
  - `DEVELOPER`: Personal counts (`myActiveLeases`, `myPendingRequests`, `myTotalOperations`, `myDeniedAttempts`).
- **200 OK**
