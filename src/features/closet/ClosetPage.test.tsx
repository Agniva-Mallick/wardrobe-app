// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authStates, fakeItem, fakeProfile } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

vi.mock('@/lib/supabase/client', async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return { supabase: createSupabaseMock().client };
});

afterEach(cleanup);

const kurta = fakeItem({ subcategory: 'kurta', colors: ['navy'], fabric: 'cotton' });
const jeans = fakeItem({
  category: 'bottom',
  subcategory: 'jeans',
  colors: ['denim'],
  fabric: 'denim',
  style_family: 'western',
  status: 'in_laundry',
});

function renderCloset(items = [kurta, jeans]) {
  renderApp('/closet', { auth: authStates.signedIn(), profile: fakeProfile(), items });
}

/** Each tile's caption (name + the status/favourite words only screen readers get). */
const tiles = () =>
  within(screen.getByRole('list', { name: 'Your clothes' }))
    .getAllByRole('link')
    .map((link) => link.querySelector('p')?.textContent);

describe('ClosetPage', () => {
  it('invites the user to add their first item when the closet is empty', () => {
    renderCloset([]);
    expect(screen.getByRole('heading', { name: 'Your closet is empty' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add your first item' }).getAttribute('href')).toBe(
      '/closet/new',
    );
  });

  it('shows every item with its status for screen readers', () => {
    renderCloset();
    expect(screen.getByText('2 items')).toBeTruthy();
    expect(tiles()).toEqual(['Navy cotton kurta', 'Denim jeans, In laundry']);
  });

  it('filters by status and by typed words', async () => {
    const user = userEvent.setup();
    renderCloset();

    await user.click(screen.getByRole('radio', { name: 'Laundry' }));
    expect(tiles()).toEqual(['Denim jeans, In laundry']);
    expect(screen.getByText('Showing 1 of 2')).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: 'Any status' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search your closet' }), 'panjabi');
    expect(tiles()).toEqual(['Navy cotton kurta']);
  });

  it('offers to clear filters when nothing matches', async () => {
    const user = userEvent.setup();
    renderCloset();

    await user.type(screen.getByRole('searchbox'), 'lehenga');
    expect(screen.getByText('Nothing matches these filters.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(tiles()).toHaveLength(2);
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('');
  });
});
