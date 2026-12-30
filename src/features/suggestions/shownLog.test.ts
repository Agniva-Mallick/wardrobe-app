// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  eventIdsFor,
  forgetShownScreens,
  forgetWornActions,
  logScreenOnce,
  saveAction,
  savedActions,
} from './shownLog';

afterEach(forgetShownScreens);

describe('shownLog', () => {
  it('logs a screen once, even when asked twice before the first insert returns', async () => {
    const insert = vi.fn(() => Promise.resolve({ 'a+b': 'ev-1' }));
    const [first, second] = await Promise.all([
      logScreenOnce('2026-12-15', 'sig', insert),
      logScreenOnce('2026-12-15', 'sig', insert),
    ]);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(first).toEqual({ 'a+b': 'ev-1' });
    expect(second).toEqual({ 'a+b': 'ev-1' });
    // Later visits get the stored ids without inserting.
    expect(await logScreenOnce('2026-12-15', 'sig', insert)).toEqual({ 'a+b': 'ev-1' });
    expect(await eventIdsFor('2026-12-15', 'sig')).toEqual({ 'a+b': 'ev-1' });
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('forgets a failed insert so the next visit retries', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('offline')));
    await expect(logScreenOnce('2026-12-15', 'sig', failing)).rejects.toThrow('offline');
    expect(eventIdsFor('2026-12-15', 'sig')).toBeNull();

    const insert = vi.fn(() => Promise.resolve({ k: 'ev-2' }));
    expect(await logScreenOnce('2026-12-15', 'sig', insert)).toEqual({ k: 'ev-2' });
  });

  it("keeps reactions for today's screens only", async () => {
    saveAction('2026-12-15', 'sig', 'a+b', 'liked');
    expect(savedActions('2026-12-15', 'sig')).toEqual({ 'a+b': 'liked' });
    // A reaction saved before logging doesn't stop the screen from being logged.
    const insert = vi.fn(() => Promise.resolve({ 'a+b': 'ev-1' }));
    await logScreenOnce('2026-12-15', 'sig', insert);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(savedActions('2026-12-15', 'sig')).toEqual({ 'a+b': 'liked' });
    // Tomorrow starts fresh.
    expect(savedActions('2026-12-16', 'sig')).toEqual({});
    expect(eventIdsFor('2026-12-16', 'sig')).toBeNull();
  });

  it('un-wears cards whose pieces were all in an undone wear log', () => {
    saveAction('2026-12-15', 'today-sig', 'a+b+c', 'worn');
    saveAction('2026-12-15', 'today-sig', 'a+d', 'worn');
    saveAction('2026-12-15', 'today-sig', 'e+f', 'liked');
    saveAction('2026-12-15', 'other-sig', 'a+b', 'worn');

    // The log had a, b, c and a layer x (layers aren't part of a card's key).
    forgetWornActions('2026-12-15', ['a', 'b', 'c', 'x']);

    expect(savedActions('2026-12-15', 'today-sig')).toEqual({
      'a+b+c': 'shown',
      'a+d': 'worn',
      'e+f': 'liked',
    });
    expect(savedActions('2026-12-15', 'other-sig')).toEqual({ 'a+b': 'shown' });

    // Another day's log doesn't touch today's cards.
    saveAction('2026-12-15', 'today-sig', 'a+b+c', 'worn');
    forgetWornActions('2026-12-14', ['a', 'b', 'c']);
    expect(savedActions('2026-12-15', 'today-sig')['a+b+c']).toBe('worn');
  });
});
