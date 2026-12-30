import { describe, expect, it } from 'vitest';
import { dayLabel, groupByDay } from './historyData';

describe('groupByDay', () => {
  it('groups consecutive logs of the same day, keeping newest first', () => {
    const logs = [
      { id: 'evening', wornOn: '2026-12-31' },
      { id: 'morning', wornOn: '2026-12-31' },
      { id: 'monday', wornOn: '2026-12-29' },
    ];
    expect(groupByDay(logs)).toEqual([
      { date: '2026-12-31', logs: [logs[0], logs[1]] },
      { date: '2026-12-29', logs: [logs[2]] },
    ]);
  });

  it('returns nothing for no logs', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe('dayLabel', () => {
  it('names today and yesterday, then the weekday and date', () => {
    expect(dayLabel('2026-12-31', '2026-12-31')).toBe('Today');
    expect(dayLabel('2026-12-30', '2026-12-31')).toBe('Yesterday');
    expect(dayLabel('2026-12-28', '2026-12-31')).toBe('Mon, 28 Dec');
  });

  it('adds the year for another year', () => {
    expect(dayLabel('2026-12-28', '2027-01-05')).toBe('Mon, 28 Dec, 2026');
    // Yesterday across the new year is still "Yesterday".
    expect(dayLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });
});
