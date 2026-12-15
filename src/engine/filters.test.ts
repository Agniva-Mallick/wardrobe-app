import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { ruleBreaks, type FilterContext } from './filters';
import { rulesFor } from './occasionRules';
import { COLD, HOT_HUMID, makeItem, MILD, RAINY } from './testing';
import { weatherFlags } from './weather';

const DATE = '2026-12-15';
const ctx = (occasion: Parameters<typeof rulesFor>[0], weather = HOT_HUMID): FilterContext => ({
  rules: rulesFor(occasion),
  date: DATE,
  weather: weatherFlags(weather),
});

describe('ruleBreaks', () => {
  it('never allows items that are not clean or are archived', () => {
    expect(
      ruleBreaks(makeItem('t_shirt', ['white'], { status: 'in_laundry' }), ctx('college')),
    ).toBeNull();
    expect(
      ruleBreaks(makeItem('t_shirt', ['white'], { archived: true }), ctx('college')),
    ).toBeNull();
    expect(ruleBreaks(makeItem('t_shirt', ['white']), ctx('college'))).toEqual([]);
  });

  it('applies the repeat rule per slot (tops 2 days, bottoms 1, shoes 0)', () => {
    const yesterday = addDays(DATE, -1);
    const today = DATE;
    expect(
      ruleBreaks(makeItem('shirt', ['white'], { lastWornOn: yesterday }), ctx('college')),
    ).toEqual(['repeat']);
    expect(
      ruleBreaks(makeItem('shirt', ['white'], { lastWornOn: addDays(DATE, -2) }), ctx('college')),
    ).toEqual([]);
    expect(
      ruleBreaks(makeItem('jeans', ['denim'], { lastWornOn: yesterday }), ctx('college')),
    ).toEqual([]);
    expect(ruleBreaks(makeItem('jeans', ['denim'], { lastWornOn: today }), ctx('college'))).toEqual(
      ['repeat'],
    );
    expect(
      ruleBreaks(makeItem('sneakers', ['white'], { lastWornOn: today }), ctx('college')),
    ).toEqual([]);
  });

  it('marks one step outside the dress code as relaxable and two steps as never', () => {
    // Interview is formality 3–5.
    expect(ruleBreaks(makeItem('t_shirt', ['white']), ctx('interview'))).toEqual(['formality']);
    expect(ruleBreaks(makeItem('shorts', ['navy']), ctx('interview'))).toBeNull();
    // Shoes get one extra step: juttis (3) are fine at a wedding (4–5).
    expect(ruleBreaks(makeItem('juttis', ['gold']), ctx('wedding_ceremony'))).toEqual([]);
  });

  it('checks style families for clothes but not for shoes and accessories', () => {
    expect(ruleBreaks(makeItem('t_shirt', ['yellow']), ctx('haldi'))).toEqual(['style']);
    expect(ruleBreaks(makeItem('joggers', ['black']), ctx('haldi'))).toBeNull();
    expect(ruleBreaks(makeItem('sneakers', ['white']), ctx('haldi'))).toEqual([]);
    expect(ruleBreaks(makeItem('watch', ['grey']), ctx('wedding_ceremony'))).toEqual([]);
  });

  it('keeps the gym to gym clothes, whatever else is relaxed', () => {
    expect(ruleBreaks(makeItem('jeans', ['denim']), ctx('gym'))).toBeNull();
    expect(ruleBreaks(makeItem('track_pants', ['black']), ctx('gym'))).toEqual([]);
  });

  it('rules out warm items in the heat and suede in likely rain', () => {
    expect(ruleBreaks(makeItem('sweater', ['grey']), ctx('college', HOT_HUMID))).toEqual([
      'weather',
    ]);
    expect(ruleBreaks(makeItem('sweater', ['grey']), ctx('college', COLD))).toEqual([]);
    const suede = makeItem('loafers', ['brown'], { fabric: 'suede' });
    expect(ruleBreaks(suede, ctx('office', RAINY))).toEqual(['weather']);
  });

  it('rules out shorts when it is cold (a weather rule, so relaxed last)', () => {
    const shorts = makeItem('shorts', ['navy']);
    expect(ruleBreaks(shorts, ctx('college', COLD))).toEqual(['weather']);
    expect(ruleBreaks(shorts, ctx('college', MILD))).toEqual([]);
  });
});
