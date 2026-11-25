import { Navigate, Outlet } from 'react-router';
import { Button } from '@/components/ui/Button';
import { FullScreenStatus } from '@/components/ui/FullScreenStatus';
import { isProfileComplete, useProfile } from './api';

/** Route guard: sends users to onboarding until their profile has a name and a city. */
export function RequireProfile() {
  const profile = useProfile();

  if (profile.isPending) return <FullScreenStatus label="Loading your profile…" />;
  if (profile.isError) {
    return (
      <FullScreenStatus busy={false} label="Couldn't load your profile. Check your connection.">
        <Button
          onClick={() => {
            void profile.refetch();
          }}
        >
          Try again
        </Button>
      </FullScreenStatus>
    );
  }
  if (!isProfileComplete(profile.data)) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}
