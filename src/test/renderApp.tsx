import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '@/app/AppRoutes';
import { AuthContext, type AuthState } from '@/features/auth/authContext';
import { itemKeys } from '@/features/closet/api';
import { profileKeys } from '@/features/profile/api';
import type { Item, Profile } from '@/lib/supabase/types';

interface RenderAppOptions {
  auth: AuthState;
  /** Pre-loaded into the query cache so no request is made. */
  profile?: Profile;
  /** Pre-loaded closet (non-archived items). */
  items?: Item[];
}

/**
 * Renders the real routes at `path` with a fake auth state. Test files that use this must mock
 * '@/lib/supabase/client' so nothing talks to a real server.
 */
export function renderApp(path: string, { auth, profile, items }: RenderAppOptions) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (auth.status === 'signed_in' && profile) {
    queryClient.setQueryData(profileKeys.detail(auth.session.user.id), profile);
  }
  if (auth.status === 'signed_in' && items) {
    queryClient.setQueryData(itemKeys.all(auth.session.user.id), items);
  }

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthContext>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}
