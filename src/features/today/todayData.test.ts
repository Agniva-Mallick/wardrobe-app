import { describe, expect, it } from 'vitest';
import type { SuggestResult, Suggestion } from '@/engine/types';
import { makeItem } from '@/engine/testing';
import {
  backFromWash,
  defaultOccasion,
  engineWeather,
  feedbackFromEvents,
  hoursLabel,
  screenSignature,
  suggestionEventRows,
  washPromptIds,
  wearRecordsFromLogs,
  weatherSummary,
  type TodayScreen,
} from './todayData';

const day = {
  date: '2026-12-15',
  hours: [
    { hour: 7, temperatureC: 14, feelsLikeC: 12, humidity: 80, rainChance: 0 },
    { hour: 9, temperatureC: 18, feelsLikeC: 17, humidity: 70, rainChance: 10 },
    { hour: 13, temperatureC: 26.4, feelsLikeC: 29, humidity: 50, rainChance: 30 },
    { hour: 17, temperatureC: 24, feelsLikeC: 25, humidity: 60, rainChance: 70 },
  ],
};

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

function screenWith(suggestions: Suggestion[], demoItemIds: string[] = []): TodayScreen {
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
    date: '2026-12-15',
    occasion: 'college',
    weather: { maxC: 29, minC: 17, humidity: 60, rainChance: 30 },
    result,
    itemsVersion: 1,
    demoItemIds,
  };
}

describe('Today data helpers', () => {
  it('falls back to college for an unknown saved occasion', () => {
    expect(defaultOccasion('haldi')).toBe('haldi');
    expect(defaultOccasion('brunch')).toBe('college');
    expect(defaultOccasion(null)).toBe('college');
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
        weather: { maxC: 29, minC: 17, humidity: 60, rainChance: 30 },
      }),
      expect.objectContaining({ request_id: 'req-1', item_ids: ['c', 'd'], rank: 2 }),
    ]);
  });

  it('does not log outfits with a demo item (rank keeps the screen position)', () => {
    const rows = suggestionEventRows(
      screenWith([suggestion('a+b', ['a', 'b']), suggestion('c+d', ['c', 'd'])], ['a']),
      'req-1',
    );
    expect(rows.map((row) => [row.item_ids, row.rank])).toEqual([[['c', 'd'], 2]]);
  });

  it('identifies a screen by date, occasion and outfit keys', () => {
    expect(screenSignature('2026-12-15', 'college', [suggestion('a+b', ['a', 'b'])])).toBe(
      '2026-12-15|college|a+b',
    );
  });

  it('only prompts to wash washable items', () => {
    const items = [
      { id: 'kurta', category: 'top', subcategory: 'kurta' },
      { id: 'shoes', category: 'footwear', subcategory: 'sneakers' },
    ];
    expect(washPromptIds(['kurta', 'shoes', 'gone'], items)).toEqual(['kurta']);
  });

  it('sends clothes that need ironing to the istriwala when back from the wash', () => {
    expect(
      backFromWash([
        { id: 'shirt', category: 'top', subcategory: 'shirt' },
        { id: 'tee', category: 'top', subcategory: 't_shirt' },
        { id: 'saree', category: 'one_piece', subcategory: 'saree' },
        { id: 'jeans', category: 'bottom', subcategory: 'jeans' },
      ]),
    ).toEqual({ toIroning: ['shirt', 'saree'], toClean: ['tee', 'jeans'] });
  });
});
