import { CalendarHeart, CalendarPlus, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { localIsoDate } from '@/engine/dates';
import { useItems } from '@/features/closet/api';
import { usePlans } from './api';
import { PlanCard } from './PlanCard';

export function PlanPage() {
  const [now] = useState(() => new Date());
  const today = localIsoDate(now);
  const plans = usePlans(today);
  const items = useItems();
  const itemsById = new Map((items.data ?? []).map((item) => [item.id, item]));
  // Set by "Save this outfit" (NewPlanPage) for a one-line confirmation.
  const location = useLocation();
  const navigate = useNavigate();
  // Kept in component state, then wiped from the history entry: otherwise the browser keeps
  // router state across reloads and "Plan saved." would show again on every refresh.
  const [savedPlanId] = useState(
    () => (location.state as { savedPlanId?: string } | null)?.savedPlanId,
  );
  const hasState = location.state !== null;
  useEffect(() => {
    if (hasState) void navigate('.', { replace: true, state: null });
  }, [hasState, navigate]);

  const newPlan = (
    <ButtonLink to="/plan/new" size="sm">
      <CalendarPlus aria-hidden className="size-4" />
      New plan
    </ButtonLink>
  );

  return (
    <>
      <PageHeader title="Plan" subtitle="Outfits for days ahead" action={newPlan} />

      {plans.isError ? (
        <div role="alert" className="flex flex-col items-center gap-4 py-6 text-center">
          <p className="text-stone-700">Couldn&apos;t load your plans. Check your connection.</p>
          <Button
            variant="secondary"
            loading={plans.isFetching}
            onClick={() => {
              void plans.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      ) : plans.isPending || items.isPending ? (
        <div aria-busy="true" aria-label="Loading plans" className="space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      ) : plans.data.length === 0 ? (
        <>
          <EmptyState icon={CalendarHeart} title="Nothing planned yet">
            Plan outfits ahead for weddings, fests, interviews and pujas. Up to 15 days ahead you
            get the forecast; after that, the usual weather for those dates.
          </EmptyState>
          <ButtonLink to="/plan/new" fullWidth className="mt-4">
            <CalendarPlus aria-hidden className="size-5" />
            Plan an outfit
          </ButtonLink>
        </>
      ) : (
        <div className="space-y-4">
          {savedPlanId && plans.data.some((plan) => plan.id === savedPlanId) ? (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-medium text-brand-900"
            >
              <Check aria-hidden className="size-4" />
              Plan saved.
            </p>
          ) : null}
          <ul aria-label="Upcoming plans" className="space-y-4">
            {plans.data.map((plan) => (
              <li key={plan.id}>
                <PlanCard
                  plan={plan}
                  today={today}
                  itemsById={itemsById}
                  highlighted={plan.id === savedPlanId}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
