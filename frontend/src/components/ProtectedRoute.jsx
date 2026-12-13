import { Navigate, useLocation } from 'react-router-dom';
import { Fragment } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback = user.role === 'ADMIN' ? '/admin/overview' : '/developer/overview';
    return <Navigate to={fallback} replace />;
  }

  return <Fragment key={user.id}>{children}</Fragment>;
}
