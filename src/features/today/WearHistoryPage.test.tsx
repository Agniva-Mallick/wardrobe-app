// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localIsoDate } from '@/engine/dates';
import { authStates, fakeItem, fakeProfile, fakeQuery } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

const today = localIsoDate();
const kurta = fakeItem({ category: 'top', subcategory: 'kurta', colors: ['yellow'] });
const jeans = fakeItem({ category: 'bottom', subcategory: 'jeans', colors: ['blue'] });

/** What the database holds; `unlog_wear` removes from it, so a refetch sees the change. */
let wearLogs: {
  id: string;
  worn_on: string;
  occasion: string | null;
  wear_log_items: { item_id: string }[];
}[];

beforeEach(() => {
  wearLogs = [
    {
      id: 'log-today',
      worn_on: today,
      occasion: 'haldi',
      wear_log_items: [{ item_id: kurta.id }, { item_id: jeans.id }],
    },
    {
      id: 'log-old',
      worn_on: addDays(today, -3),
      occasion: null,
      wear_log_items: [{ item_id: 'deleted-item' }],
    },
  ];
  mock.from.mockReset();
  mock.from.mockImplementation((table: string) => {
    const { query } = fakeQuery(() =>
      table === 'wear_logs' ? { data: wearLogs, error: null } : { data: [], error: null },
    );
    return query;
  });
  mock.rpc.mockReset();
  mock.rpc.mockImplementation((fn: string, args: { p_wear_log_id: string }) => {
    if (fn === 'unlog_wear') wearLogs = wearLogs.filter((log) => log.id !== args.p_wear_log_id);
    return Promise.resolve({ data: null, error: null });
  });
});
afterEach(cleanup);

function renderHistory() {
  return renderApp('/today/history', {
    auth: authStates.signedIn(),
    profile: fakeProfile(),
    items: [kurta, jeans],
  });
}

describe('WearHistoryPage', () => {
  it('lists logs by day with their pieces', async () => {
    renderHistory();

    const todayGroup = await screen.findByRole('region', { name: 'Today' });
    expect(within(todayGroup).getByText('Haldi')).toBeTruthy();
    expect(within(todayGroup).getByRole('link', { name: /yellow.*kurta/i })).toBeTruthy();
    expect(within(todayGroup).getByRole('link', { name: /blue.*jeans/i })).toBeTruthy();

    const older = screen.getAllByRole('region')[1];
    expect(older?.textContent).toContain('Worn');
    expect(older?.textContent).toContain('Deleted from your closet');
  });

  it('removes a log after a confirmation', async () => {
    const user = userEvent.setup();
    renderHistory();
    const todayGroup = await screen.findByRole('region', { name: 'Today' });

    await user.click(within(todayGroup).getByRole('button', { name: 'Remove' }));
    expect(within(todayGroup).getByText(/wear count goes down by one/)).toBeTruthy();
    expect(mock.rpc).not.toHaveBeenCalled();

    // Only the confirmation's Remove is left.
    await user.click(within(todayGroup).getByRole('button', { name: 'Remove' }));
    expect(mock.rpc).toHaveBeenCalledWith('unlog_wear', { p_wear_log_id: 'log-today' });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Today' })).toBeNull();
    });
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });

  it('keeps the log and says why when removing fails', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'unlog_wear: unknown wear log' } });
    const user = userEvent.setup();
    renderHistory();
    const todayGroup = await screen.findByRole('region', { name: 'Today' });

    await user.click(within(todayGroup).getByRole('button', { name: 'Remove' }));
    // Only the confirmation's Remove is left.
    await user.click(within(todayGroup).getByRole('button', { name: 'Remove' }));

    expect((await within(todayGroup).findByRole('alert')).textContent).toContain(
      'unknown wear log',
    );
    expect(screen.getByRole('region', { name: 'Today' })).toBeTruthy();
  });

  it('explains the page when nothing is logged yet', async () => {
    wearLogs = [];
    renderHistory();
    expect(await screen.findByRole('heading', { name: 'Nothing logged yet' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Log what I wore' })).toBeTruthy();
  });
});
