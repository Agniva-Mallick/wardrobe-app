// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStates, fakeItem, fakeProfile, fakeQuery, TEST_USER_ID } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

const photoPath = `${TEST_USER_ID}/item-1-abcd1234.webp`;
const thumbPath = `${TEST_USER_ID}/item-1-abcd1234-thumb.webp`;

beforeEach(() => {
  mock.from.mockReset();
  mock.bucket.remove.mockClear();
});
afterEach(cleanup);

function renderItem(item = fakeItem()) {
  return renderApp(`/closet/${item.id}`, {
    auth: authStates.signedIn(),
    profile: fakeProfile(),
    items: [item],
  });
}

describe('ItemDetailPage', () => {
  it('says so when the item is not in the closet', () => {
    renderApp('/closet/does-not-exist', {
      auth: authStates.signedIn(),
      profile: fakeProfile(),
      items: [fakeItem()],
    });
    expect(screen.getByText('This item isn’t in your closet any more.')).toBeTruthy();
  });

  it('moves an item to the laundry in one tap and resets its wear counter', async () => {
    const user = userEvent.setup();
    const item = fakeItem({ wears_since_wash: 2 });
    const { query, calls } = fakeQuery({
      data: { ...item, status: 'in_laundry', wears_since_wash: 0 },
      error: null,
    });
    mock.from.mockReturnValue(query);
    renderItem(item);

    await user.click(screen.getByRole('radio', { name: 'In laundry' }));

    // Optimistic: checked before the server answers.
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'In laundry' }).checked).toBe(true);
    await waitFor(() => {
      expect(calls).toContainEqual({
        method: 'update',
        args: [{ status: 'in_laundry', lent_to: null, wears_since_wash: 0 }],
      });
    });
    expect(calls).toContainEqual({ method: 'eq', args: ['id', item.id] });
  });

  it('asks who borrowed it before marking it lent', async () => {
    const user = userEvent.setup();
    const item = fakeItem();
    const { query, calls } = fakeQuery({
      data: { ...item, status: 'lent', lent_to: 'Riya' },
      error: null,
    });
    mock.from.mockReturnValue(query);
    renderItem(item);

    await user.click(screen.getByRole('radio', { name: 'Lent' }));
    expect(calls).toEqual([]); // nothing saved yet
    await user.type(screen.getByRole('textbox', { name: /Lent to/ }), '  Riya ');
    await user.click(screen.getByRole('button', { name: 'Mark as lent' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        method: 'update',
        args: [{ status: 'lent', lent_to: 'Riya' }],
      });
    });
    expect(await screen.findByText('Lent to Riya.')).toBeTruthy();
  });

  it('deletes the photo files, then archives the row, after a confirmation', async () => {
    const user = userEvent.setup();
    const item = fakeItem({ photo_path: photoPath, thumb_path: thumbPath });
    const { query, calls } = fakeQuery({ data: null, error: null });
    mock.from.mockReturnValue(query);
    renderItem(item);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(mock.bucket.remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete' })); // the confirm button

    await waitFor(() => {
      expect(mock.bucket.remove).toHaveBeenCalledWith([photoPath, thumbPath]);
    });
    await waitFor(() => {
      expect(calls.find((call) => call.method === 'update')?.args[0]).toMatchObject({
        photo_path: null,
        thumb_path: null,
        archived_at: expect.any(String) as string,
      });
    });
    expect(await screen.findByRole('heading', { name: 'Your closet is empty' })).toBeTruthy();
  });
});
