import { describe, expect, it } from 'vitest';
import { ENGINE_CONFIG } from './config';
import { addDays } from './dates';
import { rulesFor } from './occasionRules';
import {
  formalityFit,
  freshness,
  preference,
  weatherFit,
  weightedScore,
  type ScoreContext,
} from './score';
import { COLD, HOT_HUMID, makeItem, MILD, RAINY } from './testing';
import { weatherFlags } from './weather';

const DATE = '2026-12-15';
const CFG = ENGINE_CONFIG;

function context(overrides: Partial<ScoreContext> = {}): ScoreContext {
  return {
    occasion: 'college',
    rules: rulesFor('college'),
    date: DATE,
    weather: weatherFlags(MILD),
    sameOccasionWears: new Map(),
    feedback: {},
    reserved: new Set(),
    cache: new Map(),
    ...overrides,
  };
}

describe('per-piece scores', () => {
  it('formality: 1 at the target, lower further away; shoes get slack but not off-style ones', () => {
    const rules = rulesFor('haldi'); // target 3, ethnic/fusion
    expect(formalityFit(makeItem('kurta', ['yellow']), rules)).toBe(1);
    expect(formalityFit(makeItem('kurti', ['yellow']), rules)).toBeCloseTo(2 / 3);
    // Kolhapuri (2) is one level off: within the shoes' slack.
    expect(formalityFit(makeItem('kolhapuri', ['brown']), rules)).toBe(1);
    expect(formalityFit(makeItem('slippers', ['black']), rules)).toBeCloseTo(
      (2 / 3) * CFG.formality.offStyleFactor,
    );
    expect(formalityFit(makeItem('sneakers', ['white']), rules)).toBeCloseTo(
      CFG.formality.offStyleFactor,
    );
  });

  it('freshness: grows with days since worn; worn to the same occasion lately or due a wash = lower', () => {
    const ctx = context();
    expect(freshness(makeItem('shirt', ['white']), ctx)).toBe(1);
    expect(freshness(makeItem('shirt', ['white'], { lastWornOn: addDays(DATE, -7) }), ctx)).toBe(
      0.5,
    );
    const kurta = makeItem('kurta', ['white'], { id: 'k', lastWornOn: addDays(DATE, -20) });
    const sameOccasion = context({ sameOccasionWears: new Map([['k', [addDays(DATE, -20)]]]) });
    expect(freshness(kurta, sameOccasion)).toBe(CFG.freshness.sameOccasionFactor);
    const due = makeItem('jeans', ['denim'], { wearsSinceWash: 4, wearsBeforeWash: 4 });
    expect(freshness(due, ctx)).toBe(CFG.freshness.dueForWashFactor);
    // Shoes are never "due for a wash".
    expect(freshness(makeItem('sneakers', ['white'], { wearsSinceWash: 60 }), ctx)).toBe(1);
  });

  it('preference: favourites, likes and occasion tags raise it; skips lower it', () => {
    const P = CFG.preference;
    expect(preference(makeItem('shirt', ['white']), context())).toBe(P.base);
    expect(preference(makeItem('shirt', ['white'], { favorite: true }), context())).toBe(
      P.base + P.favourite,
    );
    const liked = makeItem('shirt', ['white'], { id: 's' });
    expect(preference(liked, context({ feedback: { s: { likes: 5, skips: 0 } } }))).toBeCloseTo(
      P.base + P.maxLikes,
    );
    expect(preference(liked, context({ feedback: { s: { likes: 0, skips: 1 } } }))).toBeCloseTo(
      P.base - P.perSkip,
    );
    const tagged = makeItem('kurta', ['white'], { occasionTags: ['college'] });
    expect(preference(tagged, context())).toBeCloseTo(P.base + P.occasionTag);
  });

  it('weather: breathable fabrics in humid heat, warm layers in the cold, no silk in the rain', () => {
    const hot = weatherFlags(HOT_HUMID);
    const cotton = weatherFit(makeItem('t_shirt', ['white'], { fabric: 'cotton' }), hot);
    const poly = weatherFit(makeItem('t_shirt', ['white'], { fabric: 'polyester' }), hot);
    expect(cotton).toBe(1);
    expect(poly).toBeLessThan(cotton ?? 0);

    const cold = weatherFlags(COLD);
    const sweater = weatherFit(makeItem('sweater', ['grey']), cold);
    const stole = weatherFit(makeItem('stole', ['pink']), cold);
    expect(sweater).toBeGreaterThan(stole ?? 1);

    const rain = weatherFlags(RAINY);
    const silk = weatherFit(makeItem('kurta', ['white'], { fabric: 'silk' }), rain);
    expect(silk).toBe(CFG.weather.rainSoftFactor);
    expect(weatherFit(makeItem('kurta', ['white']), null)).toBeUndefined();
  });
});

describe('weightedScore', () => {
  it('averages only the components that apply', () => {
    expect(weightedScore({ colour: 1, formality: 0 })).toBeCloseTo(
      CFG.weights.colour / (CFG.weights.colour + CFG.weights.formality),
    );
    expect(weightedScore({})).toBe(0);
  });
});
