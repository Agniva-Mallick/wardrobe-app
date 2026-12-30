// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { localIsoDate } from '@/engine/dates';
import { authStates, fakeItem, fakeProfile, fakeQuery } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return createSupabaseMock();
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));

const createObjectURL = vi.fn<(file: File) => string>(() => 'blob:data');
let linkClick: MockInstance;
beforeEach(() => {
  mock.from.mockReset();
  createObjectURL.mockClear();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  // jsdom can't follow a download link ("navigation to another Document").
  linkClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderProfile() {
  renderApp('/profile', {
    auth: authStates.signedIn(),
    profile: fakeProfile(),
    items: [fakeItem()],
  });
}

describe('Download my data', () => {
  it('downloads one JSON file with every table', async () => {
    const user = userEvent.setup();
    const item = fakeItem();
    mock.from.mockImplementation(
      (table: string) => fakeQuery({ data: table === 'items' ? [item] : [], error: null }).query,
    );
    renderProfile();

    await user.click(screen.getByRole('button', { name: 'Download my data' }));

    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      "Saved to your downloads: one JSON file. Photos aren't in it; they stay in the app.",
    );
    const file = createObjectURL.mock.calls[0]?.[0];
    expect(file?.name).toBe(`wardrobe-data-${localIsoDate()}.json`);
    const body = JSON.parse((await file?.text()) ?? '{}') as Record<string, unknown>;
    expect(body.items).toEqual([item]);
    expect(body.wear_logs).toEqual([]);
    expect(linkClick).toHaveBeenCalledTimes(1);
  });

  it('says so when the data cannot be read', async () => {
    const user = userEvent.setup();
    mock.from.mockImplementation(
      () => fakeQuery({ data: null, error: new Error('offline') }).query,
    );
    renderProfile();

    await user.click(screen.getByRole('button', { name: 'Download my data' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      "Couldn't download your data.",
    );
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});
