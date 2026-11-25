import { CalendarHeart } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';

export function PlanPage() {
  return (
    <>
      <PageHeader title="Plan" />
      <EmptyState icon={CalendarHeart} title="Nothing planned yet">
        Plan outfits ahead for weddings, fests, interviews and pujas.
      </EmptyState>
    </>
  );
}
