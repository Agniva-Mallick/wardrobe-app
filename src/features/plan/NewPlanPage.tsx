import { Info, Shuffle } from 'lucide-react';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import type { OccasionId } from '@/domain/occasions';
import { addDays, localIsoDate } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';
import { useProfile } from '@/features/profile/api';
import { useLogShownSuggestions } from '@/features/suggestions/api';
import { OccasionSelect } from '@/features/suggestions/OccasionSelect';
import { defaultOccasion } from '@/features/suggestions/suggestionData';
import {
  useSuggestionScreen,
  type ScreenRequest,
} from '@/features/suggestions/useSuggestionScreen';
import { WeatherCard } from '@/features/suggestions/WeatherCard';
import type { Profile } from '@/lib/supabase/types';
import { usePlans } from './api';
import { PlanOutfitCard } from './PlanOutfitCard';
import { reservedItemIds } from './planData';

/** Plans go up to a year ahead (typical weather needs last year's dates). */
const MAX_DAYS_AHEAD = 365;
/** The database allows 80; the title must fit on one line of a phone card anyway. */
const TITLE_MAX = 80;
/** Plans within 2 days of each other share no pieces if it can be helped. */
const RESERVE_WINDOW_DAYS = 2;

export function NewPlanPage() {
  const profile = useProfile().data;
  return profile ? <NewPlan profile={profile} /> : null;
}

function validDate(value: string | null, today: IsoDate): IsoDate | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value >= today && value <= addDays(today, MAX_DAYS_AHEAD) ? value : null;
}

function NewPlan({ profile }: { profile: Profile }) {
  const ids = useId();
  const [now] = useState(() => new Date());
  const today = localIsoDate(now);
  // Date and occasion live in the URL, so Back from an item's page returns to the same screen.
  const [params, setParams] = useSearchParams();
  const date = validDate(params.get('date'), today) ?? addDays(today, 1);
  const occasion = defaultOccasion(params.get('occasion') ?? profile.default_occasion);
  // Local state: an input controlled by the URL drops fast keystrokes (see CLAUDE.md).
  const [title, setTitle] = useState(() => params.get('title') ?? '');

  // Shuffle rounds belong to one date + occasion; changing either starts at round 0.
  const fresh: ScreenRequest = { occasion, round: 0, seenKeys: [] };
  const [shuffle, setShuffle] = useState({ date, request: fresh });
  const request =
    shuffle.date === date && shuffle.request.occasion === occasion ? shuffle.request : fresh;

  const plans = usePlans(today);
  const reserved = plans.isLoading
    ? undefined
    : reservedItemIds(
        plans.data ?? [],
        addDays(date, -RESERVE_WINDOW_DAYS),
        addDays(date, RESERVE_WINDOW_DAYS),
      );

  const { screen, items, weather } = useSuggestionScreen({
    source: 'plan',
    profile,
    today,
    date,
    request,
    reservedItemIds: reserved,
  });
  useLogShownSuggestions(screen);

  const itemsById = new Map((items.data ?? []).map((item) => [item.id, item]));

  function update(next: { date?: IsoDate; occasion?: OccasionId }) {
    const merged = new URLSearchParams(params);
    merged.set('date', next.date ?? date);
    merged.set('occasion', next.occasion ?? occasion);
    if (title.trim()) merged.set('title', title.trim());
    else merged.delete('title');
    setParams(merged, { replace: true });
  }

  function shuffleNow() {
    if (!screen) return;
    setShuffle({
      date,
      request: {
        occasion,
        round: request.round + 1,
        seenKeys: [...request.seenKeys, ...screen.result.suggestions.map((s) => s.key)],
      },
    });
  }

  return (
    <>
      <BackButton fallback="/plan" label="Plan" />
      <h1 className="text-2xl font-bold tracking-tight">Plan an outfit</h1>

      <div className="mt-4 space-y-4">
        <div>
          <label
            htmlFor={`${ids}-date`}
            className="mb-1.5 block text-sm font-medium text-stone-600"
          >
            Date
          </label>
          <input
            id={`${ids}-date`}
            type="date"
            required
            min={today}
            max={addDays(today, MAX_DAYS_AHEAD)}
            value={date}
            onChange={(event) => {
              // Ignore half-typed or out-of-range dates (desktop typing goes through 0002-…).
              const next = validDate(event.target.value, today);
              if (next) update({ date: next });
            }}
            className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base font-semibold outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <OccasionSelect
          label="Occasion"
          value={occasion}
          onChange={(next) => {
            update({ occasion: next });
          }}
        />
        <div>
          <label
            htmlFor={`${ids}-title`}
            className="mb-1.5 block text-sm font-medium text-stone-600"
          >
            Name <span className="font-normal text-stone-500">(optional)</span>
          </label>
          <input
            id={`${ids}-title`}
            type="text"
            maxLength={TITLE_MAX}
            placeholder="e.g. Riya's sangeet"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            onBlur={() => {
              update({});
            }}
            className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <WeatherCard
          occasion={occasion}
          city={profile.city}
          weather={weather}
          emptyText="No weather for this day, so these suggestions don't account for it."
        />
      </div>

      <div className="mt-5 space-y-4">
        {items.isError ? (
          <div role="alert" className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="text-stone-700">Couldn&apos;t load your closet. Check your connection.</p>
            <Button
              variant="secondary"
              loading={items.isFetching}
              onClick={() => {
                void items.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : !screen ? (
          <div aria-busy="true" aria-label="Finding outfits" className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-60 animate-pulse rounded-2xl bg-stone-200" />
            ))}
          </div>
        ) : screen.result.suggestions.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-6 text-center">
            <p className="text-stone-700">{screen.result.missing ?? 'No outfits to suggest.'}</p>
            {request.round > 0 ? (
              <Button
                variant="secondary"
                className="mt-4"
                onClick={() => {
                  setShuffle({ date, request: fresh });
                }}
              >
                <Shuffle aria-hidden className="size-5" />
                Start over
              </Button>
            ) : null}
          </section>
        ) : (
          <>
            {screen.result.note ? (
              <p
                role="note"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
              >
                <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                {screen.result.note}
              </p>
            ) : null}
            {screen.result.suggestions.map((suggestion, index) => (
              <PlanOutfitCard
                key={`${screen.signature}|${suggestion.key}`}
                screen={screen}
                suggestion={suggestion}
                index={index}
                itemsById={itemsById}
                title={title}
              />
            ))}
            <Button variant="secondary" fullWidth onClick={shuffleNow}>
              <Shuffle aria-hidden className="size-5" />
              Shuffle
            </Button>
          </>
        )}
      </div>
    </>
  );
}
