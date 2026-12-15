import { describe, expect, it } from 'vitest';
import { addDays, dayNumber, daysBetween } from './dates';
import { summariseWeather, weatherFlags, type HourlyWeather } from './weather';

describe('summariseWeather', () => {
  const day: HourlyWeather[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    // 26°C at night, 36°C at 14:00
    temperatureC: 36 - Math.abs(14 - hour) * (10 / 14),
    humidity: hour < 12 ? 80 : 60,
    rainChance: hour === 20 ? 70 : 10,
  }));

  it("uses only the occasion's hours (end exclusive)", () => {
    const evening = summariseWeather(day, [18, 24]);
    expect(evening?.maxC).toBeCloseTo(36 - 4 * (10 / 14));
    expect(evening?.minC).toBeCloseTo(36 - 9 * (10 / 14));
    expect(evening?.humidity).toBe(60);
    expect(evening?.rainChance).toBe(70);
    const morning = summariseWeather(day, [9, 12]);
    expect(morning?.rainChance).toBe(10);
    expect(morning?.humidity).toBe(80);
  });

  it('returns null when the forecast has no hours in the window', () => {
    expect(summariseWeather(day.slice(0, 6), [18, 24])).toBeNull();
  });
});

describe('weatherFlags', () => {
  it('classifies heat, humidity, cold and rain from config thresholds', () => {
    expect(weatherFlags({ maxC: 34, minC: 28, humidity: 75, rainChance: 0 })).toMatchObject({
      hot: true,
      humid: true,
      scorching: true,
      cold: false,
      rainLikely: false,
    });
    expect(weatherFlags({ maxC: 16, minC: 9, humidity: 75, rainChance: 65 })).toMatchObject({
      hot: false,
      humid: false,
      cold: true,
      rainLikely: true,
    });
  });
});

describe('dates', () => {
  it('counts calendar days without timezone drift', () => {
    expect(daysBetween('2026-12-15', '2026-12-14')).toBe(1);
    expect(daysBetween('2026-03-01', '2026-02-28')).toBe(1);
    expect(daysBetween('2026-12-14', '2026-12-15')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(() => dayNumber('15/12/2026')).toThrow();
  });
});
