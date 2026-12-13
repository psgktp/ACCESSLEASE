# AccessLease — Security Design

## 1. Authentication and roles

Public registration assigns the developer role and rejects an explicit role. Registration, login, and development seed credentials must fit inside bcrypt's 72 UTF-8 byte input limit. Previously stored hashes remain compatible with passwords within that limit. Password hashes are excluded from user responses. Registration and login are rate-limited. Startup rejects the example JWT secret and requires a non-placeholder value of at least 32 characters.

`authenticate` verifies the JWT with HS256, requires an expiry and an ObjectId subject, and loads the current user from MongoDB. Account activation and role are read from that user record. `requireRole('ADMIN')` guards review and revocation. The service also rejects approval of a reviewer's own request. Private record queries include the developer's owner ID in the database filter.

## 2. Approval on standalone MongoDB

Approving, rejecting, and cancelling use an atomic update conditioned on `PENDING`. The approval writes fixed terms and review time in that same update. The lease insert is an upsert keyed by the unique request ID. The upsert sets fields only on insert, and a concurrent duplicate-key result is followed by a lookup. A separate update links the approved request to that lease. Tests inject failures at both the insert and link steps.

An approval can become visible before its lease exists. An authenticated administrator can retry the approval with matching terms or an empty body. If the lease exists but the link is missing, the lease can authorize its owner and a retry repairs the link. Because the grant window starts at the original review time, a delayed recovery can produce an already-expired lease. An inconsistent historical approval with neither a lease nor recorded terms cannot be reconstructed automatically.

## 3. Protected operation admission

Routes bind the resource key and required permission. The middleware verifies the selector and then looks up the active resource and its current permissions. `consumeUsage` matches the selected lease, owner, resource, and required permission against the same document. It checks `revokedAt: null` and combines these comparisons in one MongoDB `$expr`:

```js
{ $and: [
  { $lte: ['$startsAt', '$$NOW'] },
  { $gt: ['$expiresAt', '$$NOW'] },
  { $lt: ['$usedCount', '$maxUsage'] },
] }
```

The matching update adds one to `usedCount` and stamps `lastUsedAt` and `updatedAt` with the database clock. Time is inclusive at the start and exclusive at expiry. A diagnostic lookup after a failed match only examines a lease owned by the caller for that resource. It provides the current observed denial reason and never admits a request. Unknown, cross-owner, and cross-resource selectors receive the same error. Administrators also need an owned lease to use protected content.

An operation spends quota when admitted. The configuration patch validates known fields before admission and writes explicit dotted paths against its scoped record. Later failures, such as a missing content record, leave quota spent. Responses report the quota at admission, so the latest value during concurrent traffic comes from the lease details endpoint.

Lease summaries use the MongoDB clock. The workspace demonstration calls a separate terminal-state check scoped to the route resource and current owner. The diagnostic cannot consume quota or access contents. Protected page state is scoped to the current user and selected lease, and obsolete pending workspace requests are aborted. Browser cancellation does not reverse a server admission.

## 4. Revocation and resource policy

Revocation writes the administrator, time, and reason onto the lease with a conditional update. Revocation and admission serialize on the lease document. Admissions committed before revocation may finish, and subsequent admission updates fail even if a request began earlier.

A resource deactivation or permission removal blocks an operation whose policy read sees the change. An admission already past that read can spend quota using its earlier policy snapshot. Approval also validates against the resource policy snapshot read just before the decision. A concurrent policy edit can race that decision, and the protected endpoint still checks current policy on each admission. Duration and usage caps affect later decisions and existing leases retain their stored grants. Re-enabling a resource or permission can make an otherwise valid lease usable again.

## 5. Audit, errors, and limits

Audits record lifecycle changes, admissions, denials, and completion or failure of admitted operations. Authenticated denial records use the caller ID and stable reason codes. Wrong-owner lease IDs and request bodies are excluded. Exhaustion appears as a denial with `LEASE_EXHAUSTED`. Audits omit passwords, JWTs, authorization headers, protected payloads, and free-text workflow notes. The metadata sanitizer strips known credential keys, and callers supply bounded fields constructed on the server.

The audit API is read-only. Administrators can query all events and developers can query events attributed to their own account. Writes are best effort. A persistence error emits an event type and error class to standard error and the primary operation continues. A crash can leave an event absent, and later approval retries repair state without backfilling audit history. Dashboard admission counts come from lease counters and denial counts reflect the events successfully recorded. Audit and dashboard reads can observe changes between queries.

The API rejects invalid primitives and unexpected fields in the Phase 3 workflow. Server failures return a generic error body and server diagnostics omit the raw error object and MongoDB connection string. The three protected resource keys are wired explicitly. Catalog metadata for a new key does not create a content API. Direct write access to MongoDB is outside the application authorization boundary.

The API limits JSON to 1 MB and uses a configured CORS origin. Responses set no-store, no-referrer, and nosniff headers. The public health response reports only connection state for MongoDB. See [Security Review](SECURITY_REVIEW.md) for route scope and verified limitations.
