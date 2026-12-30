// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localIsoDate } from '@/engine/dates';
import { suggestOutfits } from '@/engine/suggest';
import type { Item } from '@/lib/supabase/types';
import type { DayForecast } from '@/lib/weather/types';
import { authStates, fakeItem, fakeProfile } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';
import {
  collegeCloset,
  planRow,
  routeTables as routeTablesFor,
  western,
} from '@/test/suggestionTables';
import { forgetShownScreens } from '@/features/suggestions/shownLog';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

// The real engine, watched: lets a test see what Today passed in (reserved items).
vi.mock('@/engine/suggest', async (importOriginal) => {
  const actual: { suggestOutfits: typeof suggestOutfits } = await importOriginal();
  return { ...actual, suggestOutfits: vi.fn(actual.suggestOutfits) };
});

// No test talks to Open-Meteo: the provider is replaced by a fake.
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
const mildDay: DayForecast = {
  date: today,
  hours: Array.from({ length: 24 }, (_, hour) => ({
    hour,
    temperatureC: 25,
    feelsLikeC: 25,
    humidity: 50,
    rainChance: 0,
  })),
};

const routeTables = (tables: Parameters<typeof routeTablesFor>[1] = {}) =>
  routeTablesFor(mock, tables);

function renderToday(items: Item[], path = '/today') {
  return renderApp(path, { auth: authStates.signedIn(), profile: fakeProfile(), items });
}

const outfits = () => screen.findAllByRole('article', { name: /^Outfit \d$/ });

beforeEach(() => {
  vi.mocked(suggestOutfits).mockClear();
  mock.from.mockReset();
  mock.rpc.mockReset();
  weather.forecastDay.mockResolvedValue(mildDay);
  weather.pastDays.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  forgetShownScreens();
});

describe('TodayPage', () => {
  it('shows three outfits with reasons and the weather, and logs them once', async () => {
    const tables = routeTables();
    renderToday(collegeCloset());

    const cards = await outfits();
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(within(card).getAllByRole('listitem').length).toBeGreaterThanOrEqual(4);
      expect(within(card).getByRole('button', { name: 'Share' })).toBeTruthy();
    }
    expect(screen.getByText('25°C')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Weather data by Open-Meteo.com' })).toBeTruthy();

    // One insert of three rows: same request id, ranks 1–3, everything a ranker needs.
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });
    const rows = tables.callsTo('suggestion_events', 'insert')[0]?.[0]?.args[0] as Record<
      string,
      unknown
    >[];
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3]);
    expect(new Set(rows.map((row) => row.request_id)).size).toBe(1);
    expect(rows[0]).toMatchObject({
      source: 'today',
      occasion: 'college',
      target_date: today,
      engine_version: expect.any(String) as string,
      weather: { maxC: 25, minC: 25, humidity: 50, rainChance: 0 },
      features: expect.objectContaining({ score: expect.any(Number) as number }) as object,
    });
    expect(rows[0]).not.toHaveProperty('action'); // the database default: 'shown'
  });

  it('explains when a rule had to be relaxed', async () => {
    routeTables();
    renderToday([
      western({
        category: 'top',
        subcategory: 'shirt',
        colors: ['white'],
        last_worn_on: addDays(today, -1),
      }),
      western({ category: 'bottom', subcategory: 'jeans', colors: ['denim'] }),
      western({ category: 'footwear', subcategory: 'sneakers', colors: ['white'] }),
    ]);

    expect(await outfits()).toHaveLength(1);
    expect(screen.getByRole('note').textContent).toBe(
      "Not enough fresh tops for college, so here's one you wore yesterday.",
    );
  });

  it('says what is missing when nothing works', async () => {
    routeTables();
    renderToday([western({ category: 'top', subcategory: 'shirt', colors: ['white'] })]);
    expect(await screen.findByText(/No clean (bottoms|footwear)/)).toBeTruthy();
  });

  it('"Wore it" calls log_wear, records the reaction and offers to wash', async () => {
    const user = userEvent.setup();
    const tables = routeTables();
    mock.rpc.mockImplementation((_name: string, args: { p_item_ids: string[] }) =>
      Promise.resolve({
        data: [{ wear_log_id: 'log-1', due_for_wash: args.p_item_ids }],
        error: null,
      }),
    );
    const items = collegeCloset();
    renderToday(items);

    const [first] = await outfits();
    if (!first) throw new Error('no outfit');
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });
    await user.click(within(first).getByRole('button', { name: 'Wore it' }));

    expect(await within(first).findByText('Logged for today')).toBeTruthy();
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    const [name, args] = mock.rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(name).toBe('log_wear');
    expect(args).toMatchObject({ p_worn_on: today, p_occasion: 'college' });
    const wornIds = args.p_item_ids as string[];
    expect(wornIds.length).toBeGreaterThanOrEqual(3);

    // The row logged for this outfit now says "worn".
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'update')).toHaveLength(1);
    });
    const [update, eq] = tables.callsTo('suggestion_events', 'update')[0] ?? [];
    expect(update?.args[0]).toMatchObject({
      action: 'worn',
      acted_at: expect.any(String) as string,
    });
    expect(eq?.args).toEqual(['id', 'ev-1']);

    // Shoes never go in the wash; the top and bottom are due.
    const washable = items.filter(
      (item) => wornIds.includes(item.id) && item.category !== 'footwear',
    );
    const prompt = within(first).getByRole('group', { name: 'Wash reminder' });
    expect(prompt.textContent).toMatch(/^Due for a wash: /);
    await user.click(within(prompt).getByRole('button', { name: 'Send to laundry' }));
    await vi.waitFor(() => {
      expect(tables.callsTo('items', 'update')).toHaveLength(1);
    });
    const [itemsUpdate, itemsIn] = tables.callsTo('items', 'update')[0] ?? [];
    expect(itemsUpdate?.args[0]).toMatchObject({ status: 'in_laundry', wears_since_wash: 0 });
    expect(itemsIn?.args).toEqual(['id', washable.map((item) => item.id)]);
  });

  it('Like updates the logged row; Skip folds the card away', async () => {
    const user = userEvent.setup();
    const tables = routeTables();
    renderToday(collegeCloset());

    const [first, second] = await outfits();
    if (!first || !second) throw new Error('no outfits');
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });

    const like = within(first).getByRole('button', { name: 'Like' });
    await user.click(like);
    expect(like.getAttribute('aria-pressed')).toBe('true');
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'update')).toHaveLength(1);
    });
    expect(tables.callsTo('suggestion_events', 'update')[0]?.[0]?.args[0]).toMatchObject({
      action: 'liked',
    });

    await user.click(within(second).getByRole('button', { name: 'Skip' }));
    expect(await screen.findByRole('article', { name: 'Outfit 2 skipped' })).toBeTruthy();
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'update')).toHaveLength(2);
    });
    const [skip, skipEq] = tables.callsTo('suggestion_events', 'update')[1] ?? [];
    expect(skip?.args[0]).toMatchObject({ action: 'skipped' });
    expect(skipEq?.args).toEqual(['id', 'ev-2']);
  });

  it('does not log outfits made of demo items', async () => {
    const user = userEvent.setup();
    const tables = routeTables();
    renderToday(collegeCloset().map((item) => ({ ...item, is_demo: true })));

    const [first] = await outfits();
    if (!first) throw new Error('no outfit');
    await user.click(within(first).getByRole('button', { name: 'Like' }));

    expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(0);
    expect(tables.callsTo('suggestion_events', 'update')).toHaveLength(0);
  });

  it('Shuffle shows other outfits as a new logged request', async () => {
    const user = userEvent.setup();
    const tables = routeTables();
    renderToday(collegeCloset());

    const before = (await outfits()).map((card) => card.textContent);
    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(1);
    });
    await user.click(screen.getByRole('button', { name: 'Shuffle' }));

    await vi.waitFor(() => {
      expect(tables.callsTo('suggestion_events', 'insert')).toHaveLength(2);
    });
    const after = (await outfits()).map((card) => card.textContent);
    expect(after).not.toEqual(before);
    const requestIds = tables
      .callsTo('suggestion_events', 'insert')
      .map((calls) => (calls[0]?.args[0] as { request_id: string }[])[0]?.request_id);
    expect(new Set(requestIds).size).toBe(2);
  });

  it('still suggests outfits without a forecast', async () => {
    routeTables();
    weather.forecastDay.mockResolvedValue(null);
    renderToday(collegeCloset());

    expect(await outfits()).toHaveLength(3);
    expect(screen.getByText(/No forecast right now/)).toBeTruthy();
  });

  it("shows today's plan at the top; Wore it logs the planned outfit", async () => {
    const user = userEvent.setup();
    const items = collegeCloset();
    const [shirt, , , jeans, , , sneakers] = items;
    if (!shirt || !jeans || !sneakers) throw new Error('closet');
    routeTables({
      plans: [planRow('p1', today, [shirt, jeans, sneakers], { title: 'Team dinner' })],
    });
    mock.rpc.mockResolvedValue({ data: [{ wear_log_id: 'log-1', due_for_wash: [] }], error: null });
    renderToday(items);

    const planned = await screen.findByRole('article', { name: 'Planned: Team dinner' });
    expect(within(planned).getAllByRole('listitem')).toHaveLength(3);
    await user.click(within(planned).getByRole('button', { name: 'Wore it' }));

    expect(await within(planned).findByText('Logged for today')).toBeTruthy();
    expect(mock.rpc).toHaveBeenCalledWith('log_wear', {
      p_item_ids: [shirt.id, jeans.id, sneakers.id],
      p_worn_on: today,
      p_occasion: 'party',
      p_outfit_id: 'outfit-p1',
    });
  });

  it('ranks pieces planned for the next 2 days lower', async () => {
    const items = collegeCloset();
    const [shirt, polo] = items;
    if (!shirt || !polo) throw new Error('closet');
    routeTables({
      plans: [
        planRow('soon', addDays(today, 2), [shirt]),
        planRow('later', addDays(today, 3), [polo]),
      ],
    });
    renderToday(items);

    expect(await outfits()).toHaveLength(3);
    // The engine applies the penalty (suggest.test.ts); Today passes only the near plan's items.
    expect(vi.mocked(suggestOutfits)).toHaveBeenCalledWith(
      expect.objectContaining({ reservedItemIds: [shirt.id] }),
    );
  });

  it('back from the wash: ironing items go to the istriwala, the rest to the closet', async () => {
    const user = userEvent.setup();
    const tables = routeTables();
    const shirt = western({ category: 'top', subcategory: 'shirt', status: 'in_laundry' });
    const tee = western({ category: 'top', subcategory: 't_shirt', status: 'in_laundry' });
    const kurta = fakeItem({ status: 'at_ironing' });
    renderToday([...collegeCloset(), shirt, tee, kurta]);

    const laundry = await screen.findByRole('region', { name: 'Laundry' });
    expect(laundry.textContent).toContain('2 in the wash · 1 at the istriwala');
    await user.click(within(laundry).getByRole('button', { name: 'Back from wash' }));
    await user.click(within(laundry).getByRole('button', { name: 'Done (2)' }));

    expect(
      await within(laundry).findByText('1 item back in your closet. 1 item off to the istriwala.'),
    ).toBeTruthy();
    const updates = tables
      .callsTo('items', 'update')
      .map(([update, inIds]) => [(update?.args[0] as { status: string }).status, inIds?.args[1]]);
    expect(updates).toEqual(
      expect.arrayContaining([
        ['at_ironing', [shirt.id]],
        ['clean', [tee.id]],
      ]),
    );
    expect(laundry.textContent).toContain('2 at the istriwala');
  });
});

describe('LogWearPage', () => {
  it('logs the picked clean items for the chosen occasion', async () => {
    const user = userEvent.setup();
    routeTables();
    mock.rpc.mockResolvedValue({ data: [{ wear_log_id: 'log-1', due_for_wash: [] }], error: null });
    const items = collegeCloset();
    const away = western({ category: 'top', subcategory: 'polo', status: 'in_laundry' });
    renderToday([...items, away], '/today/log?occasion=office');

    expect(screen.getByRole('heading', { name: 'Log what I wore' })).toBeTruthy();
    // Only clean items can be picked.
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(items.length);

    const [shirt, , , jeans] = items;
    if (!shirt || !jeans) throw new Error('missing items');
    await user.click(screen.getByRole('button', { name: 'White cotton shirt' }));
    await user.click(screen.getByRole('button', { name: /denim jeans/i }));
    await user.click(screen.getByRole('button', { name: 'Log 2 items' }));

    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy();
    expect(mock.rpc).toHaveBeenCalledWith('log_wear', {
      p_item_ids: [shirt.id, jeans.id],
      p_worn_on: today,
      p_occasion: 'office',
    });
  });
});
