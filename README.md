# AccessLease

Time and Usage-Bound Access Management and Enforcement System.

## Overview

AccessLease is a lightweight privileged access management (PAM) MERN application that allows developers to request temporary, bounded access to protected resources. The backend enforces three orthogonal access controls on every protected request:

- **Time-based access**: server-side `expiresAt` enforcement.
- **Usage-based access**: atomic operation quota enforcement (`usedCount < maxUsage`).
- **Permission-based access**: resource-scoped permission enforcement (`READ`, `UPDATE`).

## Project Structure

```text
d:\mernproject\
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── REQUIREMENTS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_CONTRACT.md
│   ├── SECURITY_DESIGN.md
│   ├── TEST_PLAN.md
│   └── DEVELOPMENT_LOG.md
├── .gitignore
├── package.json
└── README.md
```

## Quick Start (Phase 1 Foundation)

1. Ensure MongoDB is running at `mongodb://127.0.0.1:27017/accesslease`.
2. Configure environment files:
   - Copy `backend/.env.example` to `backend/.env`
   - Copy `frontend/.env.example` to `frontend/.env`
3. Install dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
4. Run backend and frontend in separate terminals:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
5. Run backend tests:
   ```bash
   npm run test:backend
   ```

## Documentation

See the `docs/` directory for the full requirements, architecture, database schema, API contract, security design, test plan, and development log.
