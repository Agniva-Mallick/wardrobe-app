import type { Session } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';

export type AuthState =
  | { status: 'loading'; session: null }
  | { status: 'signed_out'; session: null }
  | { status: 'signed_in'; session: Session };

/** Provided by <AuthProvider>; tests provide a fake value directly. */
export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth() must be used inside <AuthProvider>');
  return auth;
}

/** For screens behind <RequireAuth>, where a session is guaranteed. */
export function useSession(): Session {
  const auth = useAuth();
  if (auth.status !== 'signed_in') {
    throw new Error('useSession() used outside a signed-in route (wrap it in <RequireAuth>)');
  }
  return auth.session;
}
