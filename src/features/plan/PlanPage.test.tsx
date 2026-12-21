// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localIsoDate } from '@/engine/dates';
import { forgetShownScreens } from '@/features/suggestions/shownLog';
import type { Item } from '@/lib/supabase/types';
import { typicalSampleRange } from '@/lib/weather/typical';
import type { DayForecast } from '@/lib/weather/types';
import { authStates, fakeProfile } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';
import { collegeCloset, planRow, routeTables } from '@/test/suggestionTables';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

const weather = vi.hoisted(() => ({
  forecastDay: vi.fn<() => Promise<DayForecast | null>>(),
  pastDays: vi.fn<() => Promise<DayForecast[]>>(),
}));
vi.mock('@/lib/weather/openMeteoForecast', () => ({
  openMeteoForecast: {
    attribution: { label: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' },
    forecastDay: weather.forecastDay,
    pastDays: weather.pastDays,
  },
}));

const today = localIsoDate();
const place = { lat: 22.57, lon: 88.36 };

function dayAt(date: string, temperatureC: number): DayForecast {
  return {
    date,
    hours: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      temperatureC,
      feelsLikeC: temperatureC,
      humidity: 60,
      rainChance: 0,
    })),
  };
}

function renderPlan(items: Item[], path = '/plan') {
  return renderApp(path, { auth: authStates.signedIn(), profile: fakeProfile(place), items });
}

const outfits = () => screen.findAllByRole('article', { name: /^Outfit \d$/ });

beforeEach(() => {
  mock.from.mockReset();
  mock.rpc.mockReset();
  weather.forecastDay.mockReset();
  weather.pastDays.mockReset();
});
afterEach(() => {
  cleanup();
  forgetShownScreens();
});

describe('PlanPage (upcoming plans)', () => {
  it('lists plans soonest first and warns about pieces that will not be ready', async () => {
    const items = collegeCloset();
    const [shirt, , , jeans, , , sneakers] = items;
    if (!shirt || !jeans || !sneakers) throw new Error('closet');
    const washing = items.map((item) =>
      item.id === shirt.id ? { ...item, status: 'in_laundry' } : item,
    );
    routeTables(mock, {
      plans: [
        planRow('later', addDays(today, 10), [shirt, jeans], { occasion: 'diwali' }),
        planRow('soon', addDays(today, 1), [shirt, jeans, sneakers], { title: 'Fresher party' }),
      ],
    });
    renderPlan(washing);

    const list = await screen.findByRole('list', { name: 'Upcoming plans' });
    const cards = within(list).getAllByRole('article');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Fresher party',
      'Diwali',
    ]);

    const [soon, later] = cards;
    if (!soon || !later) throw new Error('cards');
    expect(within(soon).getByText('Tomorrow')).toBeTruthy();
    expect(within(soon).getByText('In laundry')).toBeTruthy();
    expect(within(soon).getByRole('note').textContent).toBe('1 piece may not be ready in time.');
    // Ten days is enough for the wash to come back.
    expect(within(later).queryByText('In laundry')).toBeNull();
    expect(within(later).queryByRole('note')).toBeNull();
  });

  it('deletes a plan after confirming', async () => {
    const user = userEvent.setup();
    const items = collegeCloset();
    routeTables(mock, { plans: [planRow('p1', addDays(today, 3), items.slice(0, 1))] });
    mock.rpc.mockResolvedValue({ data: null, error: null });
    renderPlan(items);

    const card = await screen.findByRole('article', { name: 'Party' });
    await user.click(within(card).getByRole('button', { name: 'Delete' }));
    const confirm = within(card).getByRole('group', { name: 'Confirm delete' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    expect(mock.rpc).toHaveBeenCalledWith('delete_plan', { p_event_id: 'p1' });
    await vi.waitFor(() => {
      expect(screen.queryByRole('article', { name: 'Party' })).toBeNull();
    });
  });

  it('starts empty, with a way to plan an outfit', async () => {
    routeTables(mock);
    renderPlan(collegeCloset());
    expect(await screen.findByText('Nothing planned yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plan an outfit' }).getAttribute('href')).toBe(
      '/plan/new',
    );
  });
});

describe('NewPlanPage', () => {
  it('suggests outfits for the date and saves one as a plan', async () => {
    const user = userEvent.setup();
    const date = addDays(today, 5);
    const plans: unknown[] = [];
    const tables = routeTables(mock, { plans });
    weather.forecastDay.mockResolvedValue(dayAt(date, 24));
    const items = collegeCloset();
    mock.rpc.mockImplementation((name: string, args: { p_item_ids: string[] }) => {
      if (name === 'save_plan') {
        const picked = items.filter((item) => args.p_item_ids.includes(item.id));
        plans.push(planRow('p-new', date, picked, { occasion: 'college', title: 'Fresher party' }));
        return Promise.resolve({ data: 'p-new', error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    renderPlan(items, `/plan/new?date=${date}&occasion=college`);

    const [first] = await outfits();
    if (!first) throw new Error('no outfit');
    expect(weather.forecastDay).toHaveBeenCalledWith(place, date, expect.any(AbortSignal));

    // Logged like Today's, but as a plan for the event's date.
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });
    const rows = tables.callsTo('suggestion_events', 'insert')[0]?.[0]?.args[0] as Record<
      string,
      unknown
    >[];
    expect(rows[0]).toMatchObject({
      source: 'plan',
      occasion: 'college',
      target_date: date,
      weather: { kind: 'forecast' },
    });

    await user.type(screen.getByRole('textbox', { name: /Name/ }), 'Fresher party');
    await user.click(within(first).getByRole('button', { name: 'Save this outfit' }));

    const [name, args] = mock.rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(name).toBe('save_plan');
    expect(args).toMatchObject({
      p_event_date: date,
      p_occasion: 'college',
      p_title: 'Fresher party',
    });
    expect((args.p_item_ids as string[]).length).toBeGreaterThanOrEqual(3);

    // Back on the list, with the new plan; the shown row now says "liked".
    expect(await screen.findByRole('status')).toHaveProperty('textContent', 'Plan saved.');
    expect(screen.getByRole('article', { name: 'Fresher party' })).toBeTruthy();
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'update')).toHaveLength(1);
    });
    const [update, eq] = tables.callsTo('suggestion_events', 'update')[0] ?? [];
    expect(update?.args[0]).toMatchObject({ action: 'liked' });
    expect(eq?.args).toEqual(['id', 'ev-1']);
  });

  it('uses typical weather from earlier years beyond the forecast', async () => {
    const date = addDays(today, 40);
    const tables = routeTables(mock);
    weather.pastDays.mockResolvedValue([dayAt('a', 30), dayAt('b', 32)]);
    renderPlan(collegeCloset(), `/plan/new?date=${date}&occasion=college`);

    expect(await outfits()).not.toHaveLength(0);
    const { start, end } = typicalSampleRange(date, today);
    expect(weather.pastDays).toHaveBeenCalledWith(place, start, end, expect.any(AbortSignal));
    expect(weather.forecastDay).not.toHaveBeenCalled();
    expect(screen.getByText('Typical weather · not a forecast')).toBeTruthy();
    expect(screen.getByText('31°C')).toBeTruthy();

    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });
    const rows = tables.callsTo('suggestion_events', 'insert')[0]?.[0]?.args[0] as Record<
      string,
      unknown
    >[];
    expect(rows[0]).toMatchObject({ target_date: date, weather: { kind: 'typical', maxC: 31 } });
  });
});
