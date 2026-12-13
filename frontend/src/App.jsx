import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import StatusPage from './pages/StatusPage.jsx';
import { AdminRequestsPage } from './pages/admin/AdminRequestsPage.jsx';
import { AdminLeasesPage } from './pages/admin/AdminLeasesPage.jsx';
import { AdminResourcesPage } from './pages/admin/AdminResourcesPage.jsx';
import { AdminUsersPage } from './pages/admin/AdminUsersPage.jsx';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage.jsx';
import { DeveloperResourcesPage } from './pages/developer/DeveloperResourcesPage.jsx';
import { DeveloperRequestsPage } from './pages/developer/DeveloperRequestsPage.jsx';
import { DeveloperLeasesPage } from './pages/developer/DeveloperLeasesPage.jsx';
import { ProtectedWorkspacePage } from './pages/developer/ProtectedWorkspacePage.jsx';
import { DeveloperHistoryPage } from './pages/developer/DeveloperHistoryPage.jsx';
import { LoadingSpinner } from './components/LoadingSpinner.jsx';

const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage.jsx')
  .then(({ AdminOverviewPage }) => ({ default: AdminOverviewPage })));
const DeveloperOverviewPage = lazy(() => import('./pages/developer/DeveloperOverviewPage.jsx')
  .then(({ DeveloperOverviewPage }) => ({ default: DeveloperOverviewPage })));

function RootRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={user.role === 'ADMIN' ? '/admin/overview' : '/developer/overview'} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/status" element={<StatusPage />} />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/admin/overview" replace />} />
                <Route path="overview" element={
                  <Suspense fallback={<LoadingSpinner label="Loading dashboard..." />}><AdminOverviewPage /></Suspense>
                } />
                <Route path="requests" element={<AdminRequestsPage />} />
                <Route path="leases" element={<AdminLeasesPage />} />
                <Route path="resources" element={<AdminResourcesPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route
                path="/developer"
                element={
                  <ProtectedRoute allowedRoles={['DEVELOPER']}>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/developer/overview" replace />} />
                <Route path="overview" element={
                  <Suspense fallback={<LoadingSpinner label="Loading dashboard..." />}><DeveloperOverviewPage /></Suspense>
                } />
                <Route path="resources" element={<DeveloperResourcesPage />} />
                <Route path="requests" element={<DeveloperRequestsPage />} />
                <Route path="leases" element={<DeveloperLeasesPage />} />
                <Route path="workspace" element={<ProtectedWorkspacePage />} />
                <Route path="history" element={<DeveloperHistoryPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>

              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
