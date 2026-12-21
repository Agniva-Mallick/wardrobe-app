import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { forgetShownScreens } from '@/features/suggestions/shownLog';
import { forgetCachedPhotos } from '@/lib/photos/photoUrls';
import { supabase } from '@/lib/supabase/client';
import { AuthContext, type AuthState } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading', session: null });

  useEffect(() => {
    // Fires INITIAL_SESSION once supabase-js has loaded the stored session (and, on the OAuth
    // callback page, exchanged the ?code= for one), then again on every sign-in/out/refresh.
    // Keep this callback synchronous: calling other supabase methods inside it can deadlock.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setState(
        session ? { status: 'signed_in', session } : { status: 'signed_out', session: null },
      );
      // Never show one user's cached data (or photos) to the next person on a shared phone.
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        void forgetCachedPhotos();
        forgetShownScreens();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [queryClient]);

  return <AuthContext value={state}>{children}</AuthContext>;
}
