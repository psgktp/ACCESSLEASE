# AccessLease — Database Design

Database: `accesslease` (MongoDB v8.x via Mongoose ODM).
All collections use `timestamps: true` (`createdAt`, `updatedAt`) unless noted otherwise (e.g., `auditlogs` uses immutable `createdAt`).

> **Phase 2 Implementation Note**: All six Mongoose models (`User`, `Resource`, `AccessRequest`, `AccessLease`, `AuditLog`, `ResourceContent`) are implemented under `backend/src/models/`, along with an idempotent seed script (`npm --prefix backend run seed`) that reads `SEED_ADMIN_PASSWORD` and `SEED_DEV_PASSWORD` from environment variables.

---

## 1. `users`

Stores authenticated platform users (`ADMIN` and `DEVELOPER`).

| Field | Type | Required | Constraints / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `name` | `String` | Yes | Trimmed, `minlength: 2`, `maxlength: 80` |
| `email` | `String` | Yes | Lowercase, trimmed, valid email regex, **unique** |
| `passwordHash` | `String` | Yes | `select: false`, bcryptjs hash |
| `role` | `String` | Yes | Enum: `['ADMIN', 'DEVELOPER']`, default `'DEVELOPER'` |
| `isActive` | `Boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamp |

**Indexes**:
- `{ email: 1 }` (`unique: true`)
- `{ role: 1, isActive: 1 }`

**Example Document**:
```json
{
  "_id": "675c10000000000000000001",
  "name": "Aarav Nair",
  "email": "aarav.nair@friggacloud.local",
  "passwordHash": "$2a$10$exampleBcryptHashValueDoNotUseInProd",
  "role": "DEVELOPER",
  "isActive": true,
  "createdAt": "2026-12-13T10:00:00.000Z",
  "updatedAt": "2026-12-13T10:00:00.000Z"
}
```

---

## 2. `resources`

Catalog of application-owned protected resources and their permitted operations.

| Field | Type | Required | Constraints / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `key` | `String` | Yes | Lowercase slug (`system-logs`, `operational-reports`, `app-config`), **unique** |
| `name` | `String` | Yes | Trimmed, `minlength: 3`, `maxlength: 100` |
| `description` | `String` | Yes | Trimmed, `maxlength: 500` |
| `allowedPermissions` | `[String]` | Yes | Non-empty subset of `['READ', 'UPDATE']` |
| `maxDurationMinutes` | `Number` | Yes | Integer `>= 1`, `<= 1440`, default `120` |
| `maxUsageLimit` | `Number` | Yes | Integer `>= 1`, `<= 1000`, default `100` |
| `isActive` | `Boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamp |

**Indexes**:
- `{ key: 1 }` (`unique: true`)
- `{ isActive: 1 }`

**Example Document**:
```json
{
  "_id": "675c20000000000000000003",
  "key": "app-config",
  "name": "Application Configuration",
  "description": "Runtime feature flags and non-secret operational settings.",
  "allowedPermissions": ["READ", "UPDATE"],
  "maxDurationMinutes": 60,
  "maxUsageLimit": 20,
  "isActive": true,
  "createdAt": "2026-12-13T10:05:00.000Z",
  "updatedAt": "2026-12-13T10:05:00.000Z"
}
```

---

## 3. `accessrequests`

Captures developer requests for temporary access and admin review decisions. Kept strictly separate from `accessleases`.

| Field | Type | Required | References / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `userId` | `ObjectId` | Yes | Ref: `User` |
| `resourceId` | `ObjectId` | Yes | Ref: `Resource` |
| `requestedPermissions` | `[String]` | Yes | Non-empty subset of `['READ', 'UPDATE']` |
| `requestedDurationMinutes` | `Number` | Yes | Integer `1..1440` |
| `requestedMaxUsage` | `Number` | Yes | Integer `1..1000` |
| `reason` | `String` | Yes | Trimmed, `minlength: 10`, `maxlength: 500` |
| `status` | `String` | Yes | Enum: `['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']`, default `'PENDING'` |
| `reviewedBy` | `ObjectId` | No | Ref: `User` (null until reviewed) |
| `reviewedAt` | `Date` | No | Set on approval/rejection |
| `reviewNote` | `String` | No | Trimmed, `maxlength: 500` |
| pprovedTerms | Object | No | Fixed permissions, durationMinutes, and maxUsage set on approval. Nullable in older records. |
| leaseId | ObjectId | No | Ref: AccessLease. Populated once the lease exists. |
| `createdAt` | `Date` | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamp |

**Indexes**:
- `{ userId: 1, status: 1, createdAt: -1 }`
- `{ status: 1, createdAt: -1 }`
- `{ resourceId: 1, status: 1 }`

**Example Document**:
```json
{
  "_id": "675c30000000000000000010",
  "userId": "675c10000000000000000001",
  "resourceId": "675c20000000000000000003",
  "requestedPermissions": ["READ", "UPDATE"],
  "requestedDurationMinutes": 30,
  "requestedMaxUsage": 5,
  "reason": "Inspect and toggle maintenance banner flag for release verification.",
  "status": "APPROVED",
  "reviewedBy": "675c10000000000000000002",
  "reviewedAt": "2026-12-13T10:15:00.000Z",
  "reviewNote": "Approved for 30m / 5 operations.",
  "approvedTerms": {"permissions": ["READ"], "durationMinutes": 30, "maxUsage": 5},
  "leaseId": "675c40000000000000000020",
  "createdAt": "2026-12-13T10:12:00.000Z",
  "updatedAt": "2026-12-13T10:15:00.000Z"
}
```

---

## 4. `accessleases`

Granted temporary access capability. Effective state (`ACTIVE`, `EXPIRED`, `EXHAUSTED`, `REVOKED`, `SCHEDULED`, `UNAVAILABLE`) is computed dynamically by the server.

| Field | Type | Required | References / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `requestId` | `ObjectId` | Yes | Ref: `AccessRequest`, **unique** |
| `userId` | `ObjectId` | Yes | Ref: `User` |
| `resourceId` | `ObjectId` | Yes | Ref: `Resource` |
| `grantedBy` | `ObjectId` | Yes | Ref: `User` |
| `permissions` | `[String]` | Yes | Non-empty subset of `['READ', 'UPDATE']` |
| `startsAt` | `Date` | Yes | Server timestamp at grant time |
| `expiresAt` | `Date` | Yes | Must be `> startsAt` |
| `maxUsage` | `Number` | Yes | Integer `>= 1` |
| `usedCount` | `Number` | Yes | Integer `>= 0`, `<= maxUsage`, default `0` |
| `lastUsedAt` | `Date` | No | Updated atomically on each admitted operation |
| `revokedAt` | `Date` | No | Null unless manually revoked |
| `revokedBy` | `ObjectId` | No | Ref: `User` |
| `revocationReason` | `String` | No | Trimmed, `maxlength: 500` |
| `createdAt` | `Date` | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamp |

**Indexes**:
- `{ requestId: 1 }` (`unique: true`)
- `{ userId: 1, resourceId: 1, expiresAt: -1 }`
- `{ revokedAt: 1, expiresAt: 1 }`

**Example Document**:
```json
{
  "_id": "675c40000000000000000020",
  "requestId": "675c30000000000000000010",
  "userId": "675c10000000000000000001",
  "resourceId": "675c20000000000000000003",
  "grantedBy": "675c10000000000000000002",
  "permissions": ["READ"],
  "startsAt": "2026-12-13T10:15:00.000Z",
  "expiresAt": "2026-12-13T10:45:00.000Z",
  "maxUsage": 5,
  "usedCount": 2,
  "lastUsedAt": "2026-12-13T10:22:00.000Z",
  "revokedAt": null,
  "revokedBy": null,
  "revocationReason": null,
  "createdAt": "2026-12-13T10:15:00.000Z",
  "updatedAt": "2026-12-13T10:22:00.000Z"
}
```

---

## 5. `auditlogs`

The API exposes a read-only security event log. Event writers supply selected metadata and omit passwords, tokens, and protected payloads.

| Field | Type | Required | References / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `actorId` | `ObjectId` | No | Ref: `User` (null for unauthenticated login failures) |
| `actorRole` | `String` | No | Enum: `['ADMIN', 'DEVELOPER', 'ANONYMOUS']` |
| `action` | `String` | Yes | e.g., `AUTH_LOGIN_SUCCESS`, `REQUEST_APPROVED`, `LEASE_REVOKED`, `RESOURCE_ACCESS_DENIED` |
| `outcome` | `String` | Yes | Enum: `['SUCCESS', 'DENIED', 'FAILURE']` |
| `targetType` | `String` | No | Enum: `['USER', 'RESOURCE', 'ACCESS_REQUEST', 'ACCESS_LEASE', 'RESOURCE_CONTENT']` |
| `targetId` | `ObjectId` | No | ID of affected document |
| `leaseId` | `ObjectId` | No | Ref: `AccessLease` |
| `resourceId` | `ObjectId` | No | Ref: `Resource` |
| `reason` | `String` | No | Denial/revocation/failure reason, `maxlength: 500` |
| `ipAddress` | `String` | No | Client IP |
| `metadata` | `Mixed` | No | Sanitized contextual key-values (no secrets) |
| `createdAt` | `Date` | Auto | `timestamps: { createdAt: true, updatedAt: false }` |

**Indexes**:
- `{ createdAt: -1 }`
- `{ actorId: 1, createdAt: -1 }`
- `{ action: 1, outcome: 1, createdAt: -1 }`
- `{ leaseId: 1, createdAt: -1 }`

**Example Document**:
```json
{
  "_id": "675c50000000000000000050",
  "actorId": "675c10000000000000000001",
  "actorRole": "DEVELOPER",
  "action": "RESOURCE_ACCESS_DENIED",
  "outcome": "DENIED",
  "targetType": "ACCESS_LEASE",
  "targetId": "675c40000000000000000020",
  "leaseId": "675c40000000000000000020",
  "resourceId": "675c20000000000000000003",
  "reason": "EXHAUSTED",
  "ipAddress": "127.0.0.1",
  "metadata": { "requestedPermission": "READ" },
  "createdAt": "2026-12-13T10:30:00.000Z"
}
```

---

## 6. `resourcecontents`

Application-owned demonstration records backing `System Logs`, `Operational Reports`, and `Application Configuration`.

| Field | Type | Required | References / Validation |
|---|---|---|---|
| `_id` | `ObjectId` | Auto | Primary key |
| `resourceId` | `ObjectId` | Yes | Ref: `Resource` |
| `resourceKey` | `String` | Yes | Enum: `['system-logs', 'operational-reports', 'app-config']` |
| `recordKey` | `String` | Yes | Unique per resource, trimmed |
| `title` | `String` | Yes | Trimmed, `maxlength: 150` |
| `payload` | `Mixed` | Yes | Structured JSON content (log entry, report metrics, or config key-value) |
| `updatedBy` | `ObjectId` | No | Ref: `User` (set on `UPDATE` operations) |
| `version` | `Number` | Yes | Integer `>= 1`, default `1` |
| `createdAt` | `Date` | Auto | Mongoose timestamp |
| `updatedAt` | `Date` | Auto | Mongoose timestamp |

**Indexes**:
- `{ resourceId: 1, recordKey: 1 }` (`unique: true`)
- `{ resourceKey: 1, updatedAt: -1 }`

The configuration examples use the shape of the seeded `runtime-settings` record.

```json
{
  "resourceKey": "app-config",
  "recordKey": "runtime-settings",
  "title": "Core Runtime Operational Settings",
  "payload": {
    "applicationName": "AccessLease Demo Service",
    "maintenanceMode": false,
    "logLevel": "INFO",
    "maxRequestLimit": 120,
    "applicationVersion": "1.0.0-demo"
  },
  "updatedBy": null,
  "version": 1
}
```

## 7. Phase 3 schema and indexing

`AccessRequest.approvedTerms` is the only new stored field. A successful compare-and-update records it alongside the review time and reviewer. A retry computes the same start and expiry from the saved review time and duration. The existing unique `AccessLease.requestId` index gates lease upserts and is initialized before the HTTP server starts. Existing indexes remain in use. Operational records and leases are retained after expiry or revocation.

The usage update matches the owned lease by ID, checks revocation and permission alongside an expression for its time window and quota, and increments `usedCount` while setting `lastUsedAt` and `updatedAt` with MongoDB's `$$NOW`.
