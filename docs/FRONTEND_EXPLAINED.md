# AccessLease Frontend Explained

This guide explains how the React frontend in `frontend/src/` works in clear, practical terms for a third-year computer science student.

---

## 1. Big Picture: Single-Page Application (SPA)

The frontend is built with **React 19**, **Vite**, **React Router**, **Tailwind CSS**, **Lucide React** (icons), and **Recharts** (charts).  
Instead of loading a new HTML page from the server on every click, React Router swaps page components inside the browser and fetches JSON data from the Express backend (`/api/v1/...`) using the browser's built-in `Fetch API`.

In development (`npm --prefix frontend run dev`), Vite runs on `http://localhost:5173` and proxies `/api` requests to the Express backend on `http://localhost:5000` (configured in `vite.config.js`).

---

## 2. Components and Props

A **component** is a reusable JavaScript function that returns JSX (HTML-like UI).  
**Props** (properties) are read-only inputs passed from a parent component to a child component:

- `StatCard({ label, value, hint, icon, tone })` displays a dashboard metric card.
- `StatusBadge({ status, label })` renders a colored pill with an icon + text label (so status is never communicated by color alone).
- `UsageProgress({ used, max })` renders a progress bar showing how many lease operations have been used out of the total allowance.
- `DataTable({ columns, rows, loading, emptyTitle })` renders a responsive table from column definitions and row objects.
- `Modal` and `ConfirmationDialog` render accessible dialogs that close when pressing `Escape`.

---

## 3. State (`useState`) and Side Effects (`useEffect`)

- **`useState`** stores data that changes over time inside a component (e.g., form inputs, loading spinners, fetched lists, modal open/closed state). When state updates, React re-renders that component.
- **`useEffect`** runs side effects after a render—such as fetching initial list data from the backend or starting a 1-second timer.

### Live Countdown Logic (`LeaseCountdown.jsx`)
`LeaseCountdown` takes `expiresAt` (the server's ISO timestamp) and computes `remainingSeconds = Math.floor((expiresAt - Date.now()) / 1000)`.  
Inside `useEffect`, it starts `window.setInterval(..., 1000)` to update the countdown display every second and **returns a cleanup function** (`() => window.clearInterval(timerId)`) so no timer leaks when the user navigates away.  
Importantly, the countdown is **for display only**—the backend remains the sole authority for enforcing lease expiry.

---

## 4. Context (`AuthContext`, `ThemeContext`, `ToastContext`)

**React Context** shares global state across the whole component tree without passing props manually through every intermediate component:

- **`AuthContext` (`context/AuthContext.jsx`)**:
  - Holds `user` and `token` **strictly in React memory** (`useState` + `useRef`).
  - **Never** writes the JWT to `localStorage` or `sessionStorage`, and never puts it in URLs. Because it lives only in memory, refreshing the browser tab clears the session and redirects to `/login`.
  - Exposes `login()`, `register()`, `refreshProfile()`, and `logout()`.
  - Registers a `401` callback with `apiClient.js` so an expired or disabled session clears memory state and redirects to `/login` with a notice. A response from an older session cannot clear the current session.
- **`ThemeContext` (`context/ThemeContext.jsx`)**:
  - Toggles the `.dark` class on `<html>` to switch between the dark slate theme (default) and light slate theme.
  - Saves only the non-sensitive `'dark' | 'light'` preference in `localStorage`.
- **`ToastContext` (`context/ToastContext.jsx`)**:
  - Displays non-blocking success, warning, info, and error notifications.

---

## 5. Custom Hooks

Custom hooks encapsulate reusable stateful logic:
- `useAuth()`, `useTheme()`, `useToast()` wrap `useContext` with safety checks.
- `useHealthCheck()` calls `GET /api/v1/health` to power the live `API & DB Online` indicator in `Topbar.jsx`.

---

## 6. Routing and Role-Based Navigation

`App.jsx` defines routes using `BrowserRouter`, `Routes`, and `Route`:
- Public routes: `/login`, `/register`, `/status`.
- Protected routes wrapped in `ProtectedRoute`:
  - `/admin/*` (`allowedRoles={['ADMIN']}`): Overview, Access Requests, Leases, Resource Management, User Management, Audit Logs, Profile.
  - `/developer/*` (`allowedRoles={['DEVELOPER']}`): Overview, Resource Catalog, My Requests, My Leases, Protected Resource Workspace, Access History, Profile.

Frontend route protection improves UX, while **actual security** is always enforced by the Express backend (`authenticate` + `requireRole` + `requireLease`).

---

## 7. Fetch API Integration and Quota Safeguards

`services/apiClient.js` wraps `fetch()` to:
1. Attach `Authorization: Bearer <token>` from `AuthContext`'s in-memory `tokenRef`.
2. Parse `{ success, message, data, meta }` or `{ success, error: { code, message } }`.
3. Never retry requests automatically.

### Protected Resource Workspace (`ProtectedWorkspacePage.jsx`)
Every admitted call to `/api/v1/protected/:resourceKey` consumes **1 operation unit** in MongoDB:
- The workspace **never** fetches protected content on mount, **never** polls protected endpoints, and **never** retries failed protected calls.
- Protected reads (`GET`) and configuration updates (`PATCH`) only run when the developer clicks an explicit action button.
- After every attempt (whether `200 OK` or `403` denial), the workspace refreshes lease metadata using the **non-consuming** `GET /api/v1/leases/:id` endpoint so `usedCount`, `remainingUsage`, and `effectiveState` stay synchronized with MongoDB.

The workspace mounts a separate operation panel for each selected lease, so changing the selection clears displayed results and draft fields and cancels obsolete browser requests. A configuration PATCH sends only the fields edited for the selected record. The terminal lease diagnostic checks for expiration, exhaustion, or revocation on the server and spends no quota. Protected content reads and updates still require an explicit click and server admission.
