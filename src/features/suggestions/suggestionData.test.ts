import { describe, expect, it } from 'vitest';
import type { SuggestResult, Suggestion } from '@/engine/types';
import { makeItem } from '@/engine/testing';
import {
  defaultOccasion,
  engineItemsFor,
  engineWeather,
  feedbackFromEvents,
  hoursLabel,
  screenSignature,
  suggestionEventRows,
  wearRecordsFromLogs,
  weatherSummary,
  type DayWeather,
  type SuggestionScreen,
} from './suggestionData';

const forecastDay = {
  date: '2026-12-15',
  hours: [
    { hour: 7, temperatureC: 14, feelsLikeC: 12, humidity: 80, rainChance: 0 },
    { hour: 9, temperatureC: 18, feelsLikeC: 17, humidity: 70, rainChance: 10 },
    { hour: 13, temperatureC: 26.4, feelsLikeC: 29, humidity: 50, rainChance: 30 },
    { hour: 17, temperatureC: 24, feelsLikeC: 25, humidity: 60, rainChance: 70 },
  ],
};
const day: DayWeather = { kind: 'forecast', day: forecastDay };

function suggestion(key: string, ids: string[]): Suggestion {
  return {
    key,
    pieces: ids.map((id) => ({ slot: 'top', item: makeItem('shirt', ['white'], { id }) })),
    score: 0.8,
    components: {},
    reasons: [],
    features: { score: 0.8, pieces: ids.length },
  };
}

function screenWith(
  suggestions: Suggestion[],
  demoItemIds: string[] = [],
  overrides: Partial<SuggestionScreen> = {},
): SuggestionScreen {
  const result: SuggestResult = {
    suggestions,
    relaxed: [],
    note: null,
    missing: null,
    engineVersion: '1.0.0',
  };
  return {
    requestKey: 'k',
    signature: 's',
    source: 'today',
    shownOn: '2026-12-15',
    date: '2026-12-15',
    occasion: 'college',
    weather: { maxC: 29, minC: 17, humidity: 60, rainChance: 30 },
    weatherKind: 'forecast',
    result,
    itemsVersion: 1,
    demoItemIds,
    ...overrides,
  };
}

describe('suggestion data helpers', () => {
  it('falls back to college for an unknown saved occasion', () => {
    expect(defaultOccasion('haldi')).toBe('haldi');
    expect(defaultOccasion('brunch')).toBe('college');
    expect(defaultOccasion(null)).toBe('college');
  });

  it('counts the wash and the istriwala as back for a day 3 or more days ahead', () => {
    const row = (id: string, status: string) => ({
      id,
      name: null,
      category: 'top',
      subcategory: 'shirt',
      colors: ['white'],
      pattern: null,
      fabric: null,
      style_family: 'western',
      formality: 2,
      warmth: 1,
      status,
      archived_at: null,
      favorite: false,
      occasion_tags: [],
      last_worn_on: null,
      wear_count: 0,
      wears_since_wash: 0,
      wears_before_wash: 2,
    });
    const rows = [
      row('wash', 'in_laundry'),
      row('istri', 'at_ironing'),
      row('lent', 'lent'),
      row('stored', 'stored'),
    ];
    const statuses = (daysAhead: number) =>
      engineItemsFor(rows, daysAhead).map((item) => item.status);
    expect(statuses(0)).toEqual(['in_laundry', 'at_ironing', 'lent', 'stored']);
    expect(statuses(2)).toEqual(['in_laundry', 'at_ironing', 'lent', 'stored']);
    expect(statuses(3)).toEqual(['clean', 'clean', 'lent', 'stored']);
  });

  it('turns wear logs into one record per item', () => {
    expect(
      wearRecordsFromLogs([
        {
          worn_on: '2026-12-14',
          occasion: 'college',
          wear_log_items: [{ item_id: 'a' }, { item_id: 'b' }],
        },
        { worn_on: '2026-12-10', occasion: null, wear_log_items: [{ item_id: 'a' }] },
      ]),
    ).toEqual([
      { itemId: 'a', wornOn: '2026-12-14', occasion: 'college' },
      { itemId: 'b', wornOn: '2026-12-14', occasion: 'college' },
      { itemId: 'a', wornOn: '2026-12-10', occasion: null },
    ]);
  });

  it('counts likes and skips per item', () => {
    expect(
      feedbackFromEvents([
        { item_ids: ['a', 'b'], action: 'liked' },
        { item_ids: ['a'], action: 'skipped' },
        { item_ids: ['a'], action: 'liked' },
        { item_ids: ['c'], action: 'worn' },
      ]),
    ).toEqual({ a: { likes: 2, skips: 1 }, b: { likes: 1, skips: 0 } });
  });

  it('gives the engine feels-like weather for the occasion hours only', () => {
    // 9–17: the 7 am and 5 pm hours are outside the window.
    expect(engineWeather(day, [9, 17])).toEqual({
      maxC: 29,
      minC: 17,
      humidity: 60,
      rainChance: 30,
    });
    expect(engineWeather(day, [20, 24])).toBeNull();
    expect(engineWeather(null, [9, 17])).toBeNull();
  });

  it('summarises air temperature for the card, with feels-like alongside', () => {
    expect(weatherSummary(day, [9, 17])).toEqual({
      minC: 18,
      maxC: 26,
      feelsMaxC: 29,
      rainChance: 30,
      humidity: 60,
    });
  });

  it('labels hour windows', () => {
    expect(hoursLabel([9, 17])).toBe('9 am – 5 pm');
    expect(hoursLabel([19, 24])).toBe('7 pm – midnight');
    expect(hoursLabel([12, 20])).toBe('noon – 8 pm');
  });

  it('builds one suggestion_events row per outfit, sharing a request id', () => {
    const rows = suggestionEventRows(
      screenWith([suggestion('a+b', ['a', 'b']), suggestion('c+d', ['c', 'd'])]),
      'req-1',
    );
    expect(rows).toEqual([
      expect.objectContaining({
        request_id: 'req-1',
        source: 'today',
        engine_version: '1.0.0',
        occasion: 'college',
        target_date: '2026-12-15',
        item_ids: ['a', 'b'],
        rank: 1,
        score: 0.8,
        features: { score: 0.8, pieces: 2 },
        weather: { maxC: 29, minC: 17, humidity: 60, rainChance: 30, kind: 'forecast' },
      }),
      expect.objectContaining({ request_id: 'req-1', item_ids: ['c', 'd'], rank: 2 }),
    ]);
  });

  it('logs a plan with its source, the event date and the typical-weather label', () => {
    const [row] = suggestionEventRows(
      screenWith([suggestion('a+b', ['a', 'b'])], [], {
        source: 'plan',
        date: '2027-02-14',
        weatherKind: 'typical',
      }),
      'req-2',
    );
    expect(row).toMatchObject({
      source: 'plan',
      target_date: '2027-02-14',
      weather: { kind: 'typical' },
    });
  });

  it('does not log outfits with a demo item (rank keeps the screen position)', () => {
    const rows = suggestionEventRows(
      screenWith([suggestion('a+b', ['a', 'b']), suggestion('c+d', ['c', 'd'])], ['a']),
      'req-1',
    );
    expect(rows.map((row) => [row.item_ids, row.rank])).toEqual([[['c', 'd'], 2]]);
  });

  it('identifies a screen by source, date, occasion and outfit keys', () => {
    expect(screenSignature('today', '2026-12-15', 'college', [suggestion('a+b', ['a', 'b'])])).toBe(
      'today|2026-12-15|college|a+b',
    );
  });
});
