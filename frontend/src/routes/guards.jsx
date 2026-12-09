import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router';
import { selectAuth } from '../features/auth/authSlice.js';
import { homePathFor } from '../lib/roles.js';

/**
 * Route guards (plan T1.3). They only decide navigation; the API enforces every rule on its own,
 * so a tampered client gains nothing (fixes D9).
 */

export function RequireAuth() {
  const { status } = useSelector(selectAuth);
  const location = useLocation();
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

export function RequireRole({ roles }) {
  const { user } = useSelector(selectAuth);
  if (!user || !roles.includes(user.role)) return <Navigate to={homePathFor(user)} replace />;
  return <Outlet />;
}

export function RequirePermission({ permission }) {
  const { user } = useSelector(selectAuth);
  if (user?.role !== 'admin' || !user.permissions?.includes(permission)) {
    return <Navigate to={homePathFor(user)} replace />;
  }
  return <Outlet />;
}

export function GuestOnly() {
  const { status, user } = useSelector(selectAuth);
  if (status === 'authenticated') return <Navigate to={homePathFor(user)} replace />;
  return <Outlet />;
}
