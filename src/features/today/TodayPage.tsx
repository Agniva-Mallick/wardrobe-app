import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function TodayPage() {
  // Read the clock once on mount, not on every render (renders must be pure).
  const [today] = useState(() => new Date());

  return (
    <>
      <PageHeader title="Today" subtitle={dateFormat.format(today)} />
      <EmptyState icon={Sparkles} title="Outfit ideas will appear here">
        Pick an occasion (college, office, a sangeet) and get three outfits from your own closet,
        matched to the weather.
      </EmptyState>
    </>
  );
}
