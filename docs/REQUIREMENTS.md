# AccessLease — Requirements Specification

## 1. Project Objective

AccessLease is a lightweight Privileged Access Management (PAM) application built on the MERN stack. It enables developers to request temporary, bounded access to protected resources and enforces three orthogonal access controls on the backend:

1. **Time-based access**: access is valid only until a server-determined `expiresAt` timestamp.
2. **Usage-based access**: access is valid only up to a server-determined `maxUsage` operation count.
3. **Permission-based access**: access is restricted to the granted resource-specific permissions (`READ`, `UPDATE`).

Access is granted as a lease ("30 minutes or 5 operations, whichever limit is reached first"). All enforcement occurs on the backend using server-side time and atomic MongoDB operations.

## 2. User Roles

### 2.1 Administrator (`ADMIN`)
- View all users and protected resources.
- Review pending access requests.
- Approve or reject access requests, with the ability to adjust approved duration, permissions, and usage limits.
- Monitor active and historical leases.
- Manually revoke leases and block subsequent admissions.
- View the application audit log.
- Monitor access statistics and analytics.

### 2.2 Developer (`DEVELOPER`)
- Authenticate securely via email and password.
- Browse available protected resources.
- Submit temporary access requests with justification reason, requested permissions, duration, and usage limit.
- Track personal request status (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`) or cancel pending requests.
- View active and historical leases, including remaining time and remaining operation quota.
- Perform actual operations (`READ` / `UPDATE`) on protected resources using an active lease.
- View personal access and operation history.

## 3. Core Modules

1. **Authentication**: Registration/login, `bcryptjs` password hashing, JWT issuance and verification.
2. **Role-Based Authorization**: Server-side `ADMIN` / `DEVELOPER` middleware.
3. **User Management**: Admin listing of users, role visibility, and account status.
4. **Protected Resource Management**: Catalog of protected resources (`System Logs`, `Operational Reports`, `Application Configuration`) and their allowed permissions.
5. **Access Request Management**: Developer request creation, listing, and cancellation.
6. **Approval and Rejection**: Admin review workflow, preventing self-approval and recording decision metadata.
7. **Temporary Lease Management**: Lease creation upon approval, effective state computation, and history tracking.
8. **Time-Based Access Enforcement**: Server-side `expiresAt > now` checks on every protected operation.
9. **Usage-Based Access Enforcement**: Atomic `usedCount < maxUsage` increment via `findOneAndUpdate`.
10. **Permission-Based Access Enforcement**: Verifying requested operation (`READ` / `UPDATE`) is within `lease.permissions` and `resource.allowedPermissions`.
11. **Manual Revocation**: Admin revocation setting `revokedAt`, `revokedBy`, and `revocationReason`.
12. **Audit Logging**: Recording security-relevant events without storing secrets or passwords.
13. **Dashboard and Analytics**: Role-appropriate operational summaries (active leases, pending requests, denials, usage trends).
14. **Automated Testing**: Unit and integration tests using `node:test` and `supertest`.

## 4. Protected Resources (Application-Owned)

| Resource Key | Display Name | Allowed Permissions | Backing Store |
|---|---|---|---|
| `system-logs` | System Logs | `READ` | `resourcecontents` collection |
| `operational-reports` | Operational Reports | `READ` | `resourcecontents` collection |
| `app-config` | Application Configuration | `READ`, `UPDATE` | `resourcecontents` collection |

These resources are application-owned MongoDB records accessed strictly through protected Express APIs. No real production servers or OS-level resources are accessed.

## 5. Lease Lifecycle & Semantics

### 5.1 Request States (`accessrequests.status`)
- `PENDING`: Submitted by a developer, awaiting admin review.
- `APPROVED`: Approved by an admin; triggers creation of a linked `AccessLease`.
- `REJECTED`: Denied by an admin with a rejection reason.
- `CANCELLED`: Cancelled by the requesting developer while still `PENDING`.

### 5.2 Effective Lease States
Precedence runs from `REVOKED` through `EXPIRED`, `EXHAUSTED`, `SCHEDULED`, `UNAVAILABLE`, then `ACTIVE`. A lease is scheduled if its start time is still in the future. A missing or inactive resource or an empty overlap with the current permission policy makes a lease unavailable. Active lease dates and quota are fixed at approval.

The backend computes state for lease displays and dashboard counts. Protected requests also check the permission specific to the route.

### 5.3 Usage Admission Definition
Usage is defined as **an authorized operation admitted by the access enforcement engine**. When a protected request passes authentication, ownership, permission, revocation, expiry, and quota checks, `usedCount` is atomically incremented before executing the resource read/update. This prevents concurrent requests from exceeding `maxUsage`. Operations that are already in flight at the moment of revocation or expiry are not guaranteed to be mid-flight cancelled.

## 6. Non-Functional Constraints

- Strict MERN stack with JavaScript (ES Modules), no TypeScript.
- Zero paid services, no runtime AI, no external cloud dependencies, no Docker requirement.
- Maintainable, modular codebase suitable for review by a senior engineer and understandable by a third-year CS student.
