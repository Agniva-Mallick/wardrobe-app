// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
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

  describe('Wear it with', () => {
    const western = { style_family: 'western', formality: 1 } as const;
    const closet = () => {
      const jeans = fakeItem({
        ...western,
        category: 'bottom',
        subcategory: 'jeans',
        colors: ['denim'],
        fabric: 'denim',
      });
      return [
        jeans,
        fakeItem({ ...western, subcategory: 't_shirt', colors: ['white'] }),
        // In the wash: still counts (ideas come from the whole closet).
        fakeItem({ ...western, subcategory: 't_shirt', colors: ['black'], status: 'in_laundry' }),
        fakeItem({
          ...western,
          category: 'footwear',
          subcategory: 'sneakers',
          colors: ['white'],
          fabric: null,
          wears_before_wash: 50,
        }),
      ];
    };

    it('counts the outfits the piece makes and shows them for an occasion', async () => {
      const user = userEvent.setup();
      const items = closet();
      const [jeans] = items;
      if (!jeans) throw new Error('no jeans');
      renderApp(`/closet/${jeans.id}`, {
        auth: authStates.signedIn(),
        profile: fakeProfile(),
        items,
      });

      const section = screen.getByRole('region', { name: 'Wear it with' });
      expect(section.textContent).toContain('Goes into 2 outfits from your closet.');
      // The usual day (college) first; every occasion where jeans work has a chip.
      expect(
        screen.getByRole('button', { name: 'College 2 outfits' }).getAttribute('aria-pressed'),
      ).toBe('true');
      expect(screen.queryByRole('button', { name: /^Gym/ })).toBeNull();

      const outfits = within(section).getAllByRole('listitem', { name: /^Outfit/ });
      expect(outfits).toHaveLength(2);
      // The black tee is in the wash: its card says so.
      expect(within(section).getAllByText('In laundry')).toHaveLength(1);
      for (const outfit of outfits) {
        // The jeans themselves aren't repeated in every card.
        const names = within(outfit)
          .getAllByRole('link')
          .map((link) => link.textContent);
        expect(names.some((name) => /jeans/i.test(name))).toBe(false);
        expect(names.some((name) => /t-shirt/i.test(name))).toBe(true);
      }

      await user.click(screen.getByRole('button', { name: 'Other outfits' }));
      expect(section.textContent).toContain("That's every outfit with this piece for college.");
      await user.click(screen.getByRole('button', { name: 'Start over' }));
      expect(within(section).getAllByRole('listitem', { name: /^Outfit/ })).toHaveLength(2);

      await user.click(screen.getByRole('button', { name: 'Casual hangout 2 outfits' }));
      expect(
        screen
          .getByRole('button', { name: 'Casual hangout 2 outfits' })
          .getAttribute('aria-pressed'),
      ).toBe('true');
      // Nothing here is logged as a suggestion.
      expect(mock.from).not.toHaveBeenCalled();
    });

    it('says so when nothing goes with it yet', () => {
      renderItem(fakeItem());
      expect(screen.getByText(/Nothing in your closet makes an outfit with it yet/)).toBeTruthy();
    });
  });
});
