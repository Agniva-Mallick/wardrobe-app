import { CircleUserRound } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" />
      <EmptyState icon={CircleUserRound} title="Not signed in">
        Google sign-in and your city (for weather) come next.
      </EmptyState>
    </>
  );
}
