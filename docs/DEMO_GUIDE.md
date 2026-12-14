# AccessLease — 3–5 Minute Demonstration Guide

This guide provides a practical, end-to-end walkthrough for an interviewer or reviewer to demonstrate AccessLease's core workflows, enforcement guarantees, and concurrency behavior in 3–5 minutes.

---

## 1. Startup Commands

Open two terminals from the repository root (`ACCESSLEASE/`):

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
npm run seed:backend
npm run dev:backend
```

**Terminal 2 — Frontend UI (`http://localhost:5173`):**
```bash
npm run dev:frontend
```

> [!NOTE]
> Ensure MongoDB is running on `127.0.0.1:27017` and both `backend/.env` and `frontend/.env` are configured per the [README](../README.md#installation-and-setup). The seed script uses your local `SEED_ADMIN_PASSWORD` and `SEED_DEV_PASSWORD` environment variables.

---

## 2. Demonstration Accounts

After running `npm run seed:backend`, three accounts exist:
- **Administrator**: `admin@accesslease.local` (or your `SEED_ADMIN_EMAIL`)
- **Developer 1**: `aarav.nair@accesslease.local`
- **Developer 2**: `maya.patel@accesslease.local`

*(Use the passwords you configured in `backend/.env` for `SEED_ADMIN_PASSWORD` and `SEED_DEV_PASSWORD`.)*

---

## 3. Live Walkthrough (3–5 Minutes)

### Step 1 — Developer Requests Temporary Access (45s)
1. Open `http://localhost:5173/login` and sign in as **Aarav Nair** (`aarav.nair@accesslease.local`).
2. Review the **Developer Overview** (`/developer/overview`) and navigate to **Resource Catalog** (`/developer/resources`).
3. Click **Request Access** on **Application Configuration** (`app-config`):
   - **Permissions**: `READ`, `UPDATE`
   - **Duration**: `15` minutes
   - **Max Usage**: `2` operations
   - **Reason**: `"Adjust non-secret log level for live demonstration."`
4. Confirm the request appears as **Pending** under **My Requests** (`/developer/requests`).

### Step 2 — Administrator Reviews and Approves (45s)
1. Sign out and sign in as **Administrator** (`admin@accesslease.local`).
2. Open **Admin Overview** (`/admin/overview`) to view live Recharts charts and pending request counts.
3. Navigate to **Access Requests** (`/admin/requests`), click **Approve** on Aarav's `app-config` request, optionally adjust terms (or approve as requested), and confirm.
4. Note that an `ACTIVE` lease is created and linked to the request.

### Step 3 — Protected Resource Operation & Quota Enforcement (60s)
1. Sign back in as **Aarav Nair** and open **Protected Workspace** (`/developer/workspace`).
2. Select the active **Application Configuration** lease.
   - Observe the live countdown timer and **0 / 2 used** (`2 left`).
   - Opening the workspace does **not** spend quota automatically.
3. Click **Read Application Configuration (Consumes 1 Quota)**.
   - Real MongoDB records (`runtime-settings`, `feature-flags`) load with `200 OK`.
   - Quota updates to **1 / 2 used** (`1 left`).
4. Update `logLevel` on `runtime-settings` (e.g., `INFO` → `WARN`) and submit **Update Configuration**.
   - MongoDB persists the change and increments `version` (`1` → `2`).
   - Quota updates to **2 / 2 used** (`0 left`), transitioning the lease to **Exhausted**.

### Step 4 — Usage Exhaustion & Permission Denial (45s)
1. With the exhausted lease selected, click **Read Application Configuration** (or the denial-check action).
   - Backend returns **`403 LEASE_EXHAUSTED`**.
   - `usedCount` remains `2` (denied requests never consume quota).
2. *(Optional permission denial)*: If you have a `READ`-only lease on `app-config` with remaining quota, attempting an `UPDATE` returns **`403 PERMISSION_DENIED`** without spending quota.

### Step 5 — Manual Revocation & Lease Expiration (45s)
- **Manual Revocation**: As Administrator, open **Access Leases** (`/admin/leases`), revoke an active lease with a reason (e.g., `"Demo revocation"`). Any subsequent developer operation against that lease immediately returns **`403 LEASE_REVOKED`**.
- **Lease Expiration**: A lease whose `expiresAt` timestamp has passed (`startsAt <= now < expiresAt`) transitions to **Expired** and returns **`403 LEASE_EXPIRED`** on any protected operation.

### Step 6 — Audit Log Verification (30s)
1. As Administrator, open **Audit Logs** (`/admin/audit-logs`).
2. Filter or inspect the chronological feed showing:
   - `ACCESS_REQUEST_CREATED`, `ACCESS_REQUEST_APPROVED`, `LEASE_CREATED`
   - `RESOURCE_ACCESS_ADMITTED`, `RESOURCE_OPERATION_COMPLETED`
   - `RESOURCE_ACCESS_DENIED` (`LEASE_EXHAUSTED` / `LEASE_REVOKED`)
   - Confirm no passwords, JWTs, or sensitive payloads appear in audit records.

---

## 4. Atomic Concurrency & Automated Suite Demonstration (30s)

To demonstrate the atomic MongoDB enforcement guarantees (`consumeUsage` and `approveRequest`) via automated integration tests:

```bash
npm run test:backend
npm --prefix frontend test
npm run build:frontend
```

Key verified concurrency behaviors in `backend/tests/core.test.js`:
- **20 concurrent protected reads** against a **5-use lease** → exactly **5** HTTP `200` admissions and **15** HTTP `403 LEASE_EXHAUSTED` denials (`usedCount = 5`).
- **12 concurrent approval requests** from two administrators → exactly **1** persisted lease (enforced by unique `AccessLease.requestId` index and compare-and-update).
