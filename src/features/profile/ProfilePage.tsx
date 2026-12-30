import { LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { occasionLabel } from '@/domain/occasions';
import { useSession } from '@/features/auth/authContext';
import { DemoClosetPanel } from '@/features/closet/DemoClosetPanel';
import { supabase } from '@/lib/supabase/client';
import { useProfile, useUpdateProfile } from './api';
import { ClosetStats } from './ClosetStats';
import { DownloadData } from './DownloadData';
import { ProfileForm } from './ProfileForm';

export function ProfilePage() {
  const session = useSession();
  const profile = useProfile();
  const update = useUpdateProfile();
  const [editing, setEditing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // <RequireProfile> only renders this page once the profile has loaded.
  if (!profile.data) return null;

  async function signOut() {
    setSigningOut(true);
    // 'local' signs out this device only; other phones/laptops stay signed in.
    await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <>
      <PageHeader title="Profile" />

      {editing ? (
        <ProfileForm
          initial={profile.data}
          submitLabel="Save"
          pending={update.isPending}
          error={update.error?.message ?? null}
          onSubmit={(patch) => {
            update.mutate(patch, {
              onSuccess: () => {
                setEditing(false);
              },
            });
          }}
          onCancel={() => {
            update.reset();
            setEditing(false);
          }}
        />
      ) : (
        <section className="rounded-2xl border border-stone-200 bg-white p-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
            <dt className="text-stone-500">Name</dt>
            <dd className="font-medium">{profile.data.display_name}</dd>
            <dt className="text-stone-500">Email</dt>
            <dd className="font-medium break-all">{session.user.email}</dd>
            <dt className="text-stone-500">City</dt>
            <dd className="font-medium">{profile.data.city}</dd>
            <dt className="text-stone-500">Usual day</dt>
            <dd className="font-medium">{occasionLabel(profile.data.default_occasion)}</dd>
          </dl>
          <Button
            variant="secondary"
            fullWidth
            className="mt-4"
            onClick={() => {
              setEditing(true);
            }}
          >
            Edit profile
          </Button>
        </section>
      )}

      <ClosetStats />

      <DemoClosetPanel className="mt-6" />

      <ButtonLink to="/privacy" variant="ghost" fullWidth className="mt-6">
        <ShieldCheck aria-hidden className="size-5" />
        Privacy
      </ButtonLink>

      <DownloadData />

      <Button
        variant="ghost"
        fullWidth
        className="mt-2"
        loading={signingOut}
        onClick={() => {
          void signOut();
        }}
      >
        {signingOut ? null : <LogOut aria-hidden className="size-5" />}
        Sign out
      </Button>

      <ButtonLink to="/profile/delete" variant="danger-ghost" fullWidth className="mt-2">
        <Trash2 aria-hidden className="size-5" />
        Delete account
      </ButtonLink>
    </>
  );
}
