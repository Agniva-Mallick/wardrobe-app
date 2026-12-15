// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CLOSETS } from '@/engine/demo/closets';
import { authStates, fakeItem, fakeProfile, fakeQuery, TEST_USER_ID } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

beforeEach(() => {
  mock.from.mockReset();
  mock.bucket.remove.mockClear();
});
afterEach(cleanup);

const tileCount = () =>
  within(screen.getByRole('list', { name: 'Your clothes' })).getAllByRole('link').length;

describe('DemoClosetPanel', () => {
  it('loads a demo closet from the empty closet in one insert', async () => {
    const user = userEvent.setup();
    const menswear = DEMO_CLOSETS.menswear.items;
    const inserted = menswear.map((_, index) =>
      fakeItem({ id: `demo-${String(index)}`, is_demo: true }),
    );
    const { query, calls } = fakeQuery({ data: inserted, error: null });
    mock.from.mockReturnValue(query);
    renderApp('/closet', { auth: authStates.signedIn(), profile: fakeProfile(), items: [] });

    await user.click(screen.getByRole('button', { name: 'Load menswear-leaning closet' }));

    expect(await screen.findByText(`${String(menswear.length)} items`)).toBeTruthy();
    expect(tileCount()).toBe(menswear.length);
    expect(mock.from).toHaveBeenCalledWith('items');
    const rows = calls.find((call) => call.method === 'insert')?.args[0] as { is_demo: boolean }[];
    expect(rows).toHaveLength(menswear.length);
    expect(rows.every((row) => row.is_demo)).toBe(true);
  });

  it('clears only demo items (and any photo added to one) after confirming', async () => {
    const user = userEvent.setup();
    const own = fakeItem({ subcategory: 'kurta' });
    const photo = `${TEST_USER_ID}/demo-1-abcd1234.webp`;
    const demo = [
      fakeItem({ is_demo: true, photo_path: photo, thumb_path: null }),
      fakeItem({ is_demo: true, subcategory: 'shirt' }),
    ];
    const { query, calls } = fakeQuery({ data: null, error: null });
    mock.from.mockReturnValue(query);
    renderApp('/profile', {
      auth: authStates.signedIn(),
      profile: fakeProfile(),
      items: [own, ...demo],
    });

    expect(screen.getByText(/2 demo items are in your closet/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Clear demo items' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    expect(
      await screen.findByRole('button', { name: 'Load menswear-leaning closet' }),
    ).toBeTruthy();
    expect(mock.bucket.remove).toHaveBeenCalledWith([photo]);
    expect(calls.map((call) => call.method)).toEqual(['delete', 'eq']);
    expect(calls[1]?.args).toEqual(['is_demo', true]);
  });
});
