import { CalendarCheck, History, Info, NotebookPen, Plus, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { PageHeader } from '@/components/ui/PageHeader';
import type { OccasionId } from '@/domain/occasions';
import { itemDisplayName } from '@/domain/itemName';
import { addDays, localIsoDate } from '@/engine/dates';
import { DemoClosetPanel } from '@/features/closet/DemoClosetPanel';
import { usePlans } from '@/features/plan/api';
import { reservedItemIds } from '@/features/plan/planData';
import { useProfile } from '@/features/profile/api';
import { useLogShownSuggestions } from '@/features/suggestions/api';
import { OccasionSelect } from '@/features/suggestions/OccasionSelect';
import { defaultOccasion } from '@/features/suggestions/suggestionData';
import {
  useSuggestionScreen,
  type ScreenRequest,
} from '@/features/suggestions/useSuggestionScreen';
import { WeatherCard } from '@/features/suggestions/WeatherCard';
import type { Item, Profile } from '@/lib/supabase/types';
import { LaundryCard } from './LaundryCard';
import { OutfitCard } from './OutfitCard';
import { PlannedTodayCard } from './PlannedTodayCard';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function TodayPage() {
  // <RequireProfile> only renders this page once the profile has loaded.
  const profile = useProfile().data;
  return profile ? <Today profile={profile} /> : null;
}

function Today({ profile }: { profile: Profile }) {
  // Read the clock once on mount, not on every render (renders must be pure).
  const [now] = useState(() => new Date());
  const date = localIsoDate(now);
  // The occasion lives in the URL, so Back from an item's page returns to the same one.
  const [params, setParams] = useSearchParams();
  const occasion = defaultOccasion(params.get('occasion') ?? profile.default_occasion);

  const [shuffle, setShuffle] = useState<ScreenRequest>({ occasion, round: 0, seenKeys: [] });
  const request: ScreenRequest =
    shuffle.occasion === occasion ? shuffle : { occasion, round: 0, seenKeys: [] };

  // Plans for today and the next 2 days: their pieces rank lower (×0.6) in today's outfits.
  const plans = usePlans(date);
  const reserved = plans.isLoading
    ? undefined
    : reservedItemIds(plans.data ?? [], date, addDays(date, 2));
  const plannedToday = (plans.data ?? []).filter((plan) => plan.date === date);

  const { screen, items, history, weather } = useSuggestionScreen({
    source: 'today',
    profile,
    today: date,
    date,
    request,
    reservedItemIds: reserved,
  });
  useLogShownSuggestions(screen);

  const all = items.data ?? [];
  const itemsById = new Map(all.map((item) => [item.id, item]));

  function changeOccasion(next: OccasionId) {
    setParams({ occasion: next }, { replace: true });
  }

  function shuffleNow() {
    if (!screen) return;
    setShuffle({
      occasion,
      round: request.round + 1,
      seenKeys: [...request.seenKeys, ...screen.result.suggestions.map((s) => s.key)],
    });
  }

  const wornTodayIds = new Set(
    (history.data ?? []).filter((wear) => wear.wornOn === date).map((wear) => wear.itemId),
  );
  const wornToday = uniqueItems([...wornTodayIds], itemsById);

  return (
    <>
      <PageHeader title="Today" subtitle={dateFormat.format(now)} />

      <div className="space-y-3">
        {plannedToday.map((plan) => (
          <PlannedTodayCard
            key={plan.id}
            plan={plan}
            today={date}
            itemsById={itemsById}
            alreadyWorn={
              plan.itemIds.length > 0 && plan.itemIds.every((id) => wornTodayIds.has(id))
            }
          />
        ))}
        <OccasionSelect value={occasion} onChange={changeOccasion} />
        <WeatherCard occasion={occasion} city={profile.city} weather={weather} />

        {wornToday.length > 0 ? (
          <p className="flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
            <CalendarCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-medium">Logged today:</span>{' '}
              {wornToday.map((item) => itemDisplayName(item)).join(', ')}
            </span>
          </p>
        ) : null}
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
          <NothingToSuggest
            text={screen.result.missing ?? 'No outfits to suggest.'}
            closetEmpty={all.length === 0}
            shuffled={request.round > 0}
            onStartOver={() => {
              setShuffle({ occasion, round: 0, seenKeys: [] });
            }}
          />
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
              <OutfitCard
                // A new screen = fresh cards (their Like/Skip state belongs to that screen).
                key={`${screen.signature}|${suggestion.key}`}
                screen={screen}
                suggestion={suggestion}
                index={index}
                itemsById={itemsById}
              />
            ))}
            <Button variant="secondary" fullWidth onClick={shuffleNow}>
              <Shuffle aria-hidden className="size-5" />
              Shuffle
            </Button>
          </>
        )}

        {all.length > 0 ? (
          <div>
            <ButtonLink to={`/today/log?occasion=${occasion}`} variant="ghost" fullWidth>
              <NotebookPen aria-hidden className="size-5" />
              Log what I wore
            </ButtonLink>
            <ButtonLink to="/today/history" variant="ghost" fullWidth>
              <History aria-hidden className="size-5" />
              Wear history
            </ButtonLink>
          </div>
        ) : null}

        <LaundryCard items={all} />
      </div>
    </>
  );
}

function uniqueItems(ids: readonly string[], itemsById: ReadonlyMap<string, Item>): Item[] {
  return [...new Set(ids)].flatMap((id) => {
    const item = itemsById.get(id);
    return item ? [item] : [];
  });
}

interface NothingToSuggestProps {
  text: string;
  closetEmpty: boolean;
  shuffled: boolean;
  onStartOver: () => void;
}

function NothingToSuggest({ text, closetEmpty, shuffled, onStartOver }: NothingToSuggestProps) {
  return (
    <section className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-6 text-center">
      <p className="text-stone-700">{text}</p>
      <div className="mt-4 flex flex-col items-center gap-3">
        {shuffled ? (
          <Button variant="secondary" onClick={onStartOver}>
            <Shuffle aria-hidden className="size-5" />
            Start over
          </Button>
        ) : closetEmpty ? (
          <ButtonLink to="/closet/new">
            <Plus aria-hidden className="size-5" />
            Add clothes
          </ButtonLink>
        ) : (
          <ButtonLink to="/closet" variant="secondary">
            Open closet
          </ButtonLink>
        )}
      </div>
      {closetEmpty ? <DemoClosetPanel className="mt-6 text-left" /> : null}
    </section>
  );
}
