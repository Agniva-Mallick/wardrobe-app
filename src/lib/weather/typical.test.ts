import { describe, expect, it } from 'vitest';
import { typicalDay, typicalSampleRange } from './typical';

describe('typical weather', () => {
  it('samples the same date last year, ± 3 days', () => {
    expect(typicalSampleRange('2027-02-14', '2026-12-21')).toEqual({
      start: '2026-02-11',
      end: '2026-02-17',
    });
  });

  it('goes back another year when last year is not history yet', () => {
    // A year ahead: "last year" is next week, so the year before is used.
    expect(typicalSampleRange('2027-12-23', '2026-12-21')).toEqual({
      start: '2025-12-20',
      end: '2025-12-26',
    });
  });

  it('moves 29 February to 1 March', () => {
    expect(typicalSampleRange('2028-02-29', '2027-06-01').start).toBe('2027-02-26');
  });

  it('averages each hour; rain chance = share of days it rained then', () => {
    const day = (date: string, temp: number, rain: number) => ({
      date,
      hours: [
        { hour: 19, temperatureC: temp, feelsLikeC: temp + 2, humidity: 60, rainChance: rain },
      ],
    });
    expect(
      typicalDay('2027-07-12', [
        day('2026-07-11', 30, 100),
        day('2026-07-12', 32, 0),
        day('2026-07-13', 31, 100),
        day('2026-07-14', 31, 0),
      ]),
    ).toEqual({
      date: '2027-07-12',
      hours: [{ hour: 19, temperatureC: 31, feelsLikeC: 33, humidity: 60, rainChance: 50 }],
    });
    expect(typicalDay('2027-07-12', [])).toBeNull();
  });
});
