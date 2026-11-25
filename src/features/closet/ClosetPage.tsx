import { Shirt } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function ClosetPage() {
  return (
    <>
      <PageHeader title="Closet" />
      <EmptyState icon={Shirt} title="Your closet is empty">
        Add clothes one at a time, or pick a batch of photos and tag them in a few taps each.
      </EmptyState>
    </>
  );
}
