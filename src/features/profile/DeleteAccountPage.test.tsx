// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasAccountDeletedNotice } from '@/features/auth/accountDeletedNotice';
import { authStates, fakeItem, fakeProfile, TEST_USER_ID } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

const files = ['item-1-aaaa.webp', 'item-1-aaaa-thumb.webp', 'item-2-bbbb.webp'];

beforeEach(() => {
  sessionStorage.clear();
  mock.rpc.mockReset();
  mock.rpc.mockResolvedValue({ data: null, error: null });
  mock.bucket.remove.mockClear();
  mock.bucket.list.mockReset();
  mock.bucket.list.mockResolvedValue({
    data: files.map((name) => ({ name, id: `id-${name}` })),
    error: null,
  });
  mock.client.auth.signOut.mockClear();
});
afterEach(cleanup);

function renderPage() {
  return renderApp('/profile/delete', {
    auth: authStates.signedIn(),
    profile: fakeProfile(),
    items: [fakeItem(), fakeItem()],
  });
}

describe('DeleteAccountPage', () => {
  it('is reached from Profile and says what will be deleted', async () => {
    const user = userEvent.setup();
    renderApp('/profile', {
      auth: authStates.signedIn(),
      profile: fakeProfile(),
      items: [fakeItem(), fakeItem()],
    });
    await user.click(screen.getByRole('link', { name: 'Delete account' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Delete account' })).toBeTruthy();
    expect(screen.getByText(/your 2 items/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Keep my account' }).getAttribute('href')).toBe(
      '/profile',
    );
  });

  it('only deletes after DELETE is typed: photos first, then the account, then signs out', async () => {
    const user = userEvent.setup();
    renderPage();
    const button = screen.getByRole('button', { name: 'Delete my account' });
    expect(button.hasAttribute('disabled')).toBe(true);

    await user.type(screen.getByLabelText(/to confirm/), 'delet');
    expect(button.hasAttribute('disabled')).toBe(true);
    await user.type(screen.getByLabelText(/to confirm/), 'e');
    expect(button.hasAttribute('disabled')).toBe(false);
    await user.click(button);

    await waitFor(() => {
      expect(mock.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });
    expect(mock.bucket.list).toHaveBeenCalledWith(TEST_USER_ID, expect.anything());
    expect(mock.bucket.remove).toHaveBeenCalledWith(files.map((f) => `${TEST_USER_ID}/${f}`));
    expect(mock.rpc).toHaveBeenCalledWith('delete_account');
    // Photos were deleted before the account (the database refuses otherwise).
    expect(mock.bucket.remove.mock.invocationCallOrder[0]).toBeLessThan(
      mock.rpc.mock.invocationCallOrder[0] ?? 0,
    );
    expect(hasAccountDeletedNotice()).toBe(true);
  });

  it('keeps the account and says so when the delete fails', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'photos still stored' } });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/to confirm/), 'DELETE');
    await user.click(screen.getByRole('button', { name: 'Delete my account' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('photos still stored');
    expect(alert.textContent).toContain('Your account is still here, but some photos were');
    expect(mock.client.auth.signOut).not.toHaveBeenCalled();
    expect(hasAccountDeletedNotice()).toBe(false);
  });
});
