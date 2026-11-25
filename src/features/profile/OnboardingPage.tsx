import { Navigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { FullScreenStatus } from '@/components/ui/FullScreenStatus';
import { PageHeader } from '@/components/ui/PageHeader';
import { isProfileComplete, useProfile, useUpdateProfile } from './api';
import { ProfileForm } from './ProfileForm';

export function OnboardingPage() {
  const profile = useProfile();
  const update = useUpdateProfile();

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
  // Saving updates the cached profile, so this also moves the user on after "Continue".
  if (isProfileComplete(profile.data)) return <Navigate to="/today" replace />;

  return (
    <main className="mx-auto max-w-lg px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10">
      <PageHeader
        title="Welcome!"
        subtitle="Two quick things so outfit ideas match your day and your weather."
      />
      <ProfileForm
        initial={profile.data}
        submitLabel="Continue"
        pending={update.isPending}
        error={update.error?.message ?? null}
        onSubmit={(patch) => {
          update.mutate(patch);
        }}
      />
    </main>
  );
}
