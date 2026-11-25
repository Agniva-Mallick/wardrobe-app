import { Navigate, Outlet } from 'react-router';
import { FullScreenStatus } from '@/components/ui/FullScreenStatus';
import { useAuth } from './authContext';

/** Route guard: renders child routes only for signed-in users. */
export function RequireAuth() {
  const auth = useAuth();

  if (auth.status === 'loading') return <FullScreenStatus label="Loading…" />;
  if (auth.status === 'signed_out') return <Navigate to="/sign-in" replace />;
  return <Outlet />;
}
