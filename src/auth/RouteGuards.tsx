import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="auth-loading" role="status">Checking your session…</div>;
  return session ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}
export function GuestOnly() {
  const { session, loading } = useAuth();
  if (loading) return <div className="auth-loading" role="status">Checking your session…</div>;
  return session ? <Navigate to="/app" replace /> : <Outlet />;
}
