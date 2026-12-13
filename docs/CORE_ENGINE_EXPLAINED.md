# AccessLease Core Engine Explained

AccessLease gives a user permission to perform specific actions on one resource for a limited time and a limited number of operations. Think of a lease as a database record for a grant such as “read Operational Reports for 30 minutes, at most five times.”

## From an access request to a lease

1. The developer submits a resource, permissions, duration, usage limit, and reason. `submitRequest` in [requestService.js](../backend/src/services/requestService.js) checks the resource policy and saves a pending request.
2. The owner can cancel while the request is pending. An administrator can approve or reject it. `closeRequest` and `approveRequest` include the pending state in their update filters so only one terminal decision wins. The approver can reduce permissions, duration, or usage.
3. The approval update saves the exact grant, reviewer, and review timestamp. `ensureLease` uses the request's unique ID and the MongoDB unique index to create at most one lease, then fills in the request's `leaseId`.
4. If the process stops halfway, another approval call can finish the grant. The already-recorded review time still defines the start of the lease. If a lease was already inserted, the retry uses that record and preserves its current counter and revocation.

An approved request records a decision. The lease carries the permissions, dates, and usage that the engine can enforce.

## How a protected request works

[auth.js](../backend/src/middleware/auth.js) authenticates the caller by verifying the JWT and looking up their current account. Authentication answers “who is making this request?” Authorization answers “may that account perform this operation now?”

[protectedRoutes.js](../backend/src/routes/protectedRoutes.js) assigns `READ` to the three GET routes and `UPDATE` to the configuration PATCH route. [requireLease.js](../backend/src/middleware/requireLease.js) gets the selected lease ID, finds the resource associated with the route, and checks that it is active and still allows the action. The caller may provide a lease ID but the route supplies the required permission.

[leaseService.js](../backend/src/services/leaseService.js) implements `consumeUsage`, which asks MongoDB to change the lease only if these conditions all hold:

- The lease ID, owner, and resource match.
- The lease includes the required permission and has no revocation timestamp.
- MongoDB's current time is at or after `startsAt` and strictly before `expiresAt`.
- `usedCount` is smaller than `maxUsage`.

The matching update adds one to the counter and records the time. This one MongoDB command is atomic for the lease document. If two requests compete for the fifth and final use, the first update moves the counter to five. The second can no longer match the database filter. Reading the counter into JavaScript and then saving the increment in a separate command would leave a gap in which both requests could pass the same check.

After admission, the route reads MongoDB records or updates a configuration record. Any validation error caught before admission leaves the quota alone. An operation that fails after admission keeps its quota charge. There is no automatic refund.

## What can happen to a lease

The list and dashboard use `leaseSummaryPipeline` from [leaseService.js](../backend/src/services/leaseService.js). It computes the first applicable state in this order.

| State | Meaning |
|---|---|
| `REVOKED` | An administrator withdrew it. |
| `EXPIRED` | The time window has ended. |
| `EXHAUSTED` | All uses are spent. |
| `SCHEDULED` | Its time window has yet to start. |
| `UNAVAILABLE` | Current resource policy leaves it with no usable permissions. |
| `ACTIVE` | It has time, quota, and at least one permission in the current resource policy. |

`revokeLease` writes the revocation time, reason, and administrator once. Admission and revocation compete on the same lease record. If revocation writes first, admission fails. If admission writes first, that operation can finish. Expiry is checked on incoming requests and expired leases remain available for history.

## Audits and scope of the guarantees

[Audit recording](../backend/src/services/auditService.js) saves the actor, event, outcome, time, and relevant identifiers. Admission and operation completion are separate events, so a recorded admission can be followed by a failure. Developers can query their own recorded activity and admins can query global activity. Writes exclude passwords, tokens, and protected payloads. If an audit write fails, the engine continues and emits a server diagnostic. A dashboard can recover the admitted count from the quota counters, while denial counts only include recorded events.

MongoDB serializes writes to one lease document. Approval, resource policy checks, content changes, and audit writes involve other documents. A concurrent policy update can happen after a request has read the older policy. An approval can temporarily have no linked lease, and a crash can leave an audit event missing. These are limits of the standalone implementation.

## Example API workflow

Use the `/api/v1` prefix and provide the appropriate bearer token. Fetch the resource ID from the catalog and use the returned IDs in subsequent calls.

| Step | Caller | HTTP request | Expected result |
|---|---|---|---|
| 1 | Developer and admin | `POST /auth/login` with each account's email and password | Each account receives a bearer token. |
| 2 | Developer | `GET /resources` | Find the ID for `operational-reports`. |
| 3 | Developer | `POST /requests` with the body below | Save the new request's `_id`. |
| 4 | Admin | `POST /requests/{requestId}/approve` with `{}` | Save `data.lease._id`. Repeating the call returns the same ID. |
| 5 | Developer | `GET /protected/operational-reports` with `x-lease-id: {leaseId}` | Get the fictional records and four remaining uses. |
| 6 | Admin | `POST /leases/{leaseId}/revoke` with `{"reason":"Work complete."}` | Get a lease with `effectiveState: "REVOKED"`. |
| 7 | Developer | Repeat the protected GET | Receive `403 LEASE_REVOKED`. |
| 8 | Developer | `GET /audit-logs?leaseId={leaseId}` | See the developer's admission and denial events. |

```json
{
  "resourceId": "<operational-reports resource ID>",
  "requestedPermissions": ["READ"],
  "requestedDurationMinutes": 30,
  "requestedMaxUsage": 5,
  "reason": "Review the fictional operational report for this release."
}
```

The [API contract](API_CONTRACT.md) has the complete paths and response examples, including the allowlisted configuration patch. The [test plan](TEST_PLAN.md) lists what was verified against MongoDB.
