// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectedColor } from '@/lib/photos/detectColors';
import type * as PhotoProcessorModule from '@/lib/photos/photoProcessor';
import { PhotoError, type ProcessedPhoto } from '@/lib/photos/processPhoto';
import { authStates, fakeItem, fakeProfile, fakeQuery, TEST_USER_ID } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return { ...createSupabaseMock(), process: vi.fn<(file: Blob) => Promise<ProcessedPhoto>>() };
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));
// Workers and canvas don't exist in jsdom; the real processor has its own tests.
vi.mock('@/lib/photos/photoProcessor', async (importOriginal) => ({
  ...(await importOriginal<typeof PhotoProcessorModule>()),
  createPhotoProcessor: () => ({ process: mock.process, dispose: vi.fn() }),
}));

function processed(colors: DetectedColor[]): ProcessedPhoto {
  const blob = new Blob(['webp'], { type: 'image/webp' });
  return {
    full: { blob, width: 600, height: 800 },
    thumb: { blob, width: 192, height: 256 },
    colors,
    originalBytes: 1000,
  };
}
const COLORS: Record<string, DetectedColor[]> = {
  'shirt.jpg': [{ id: 'maroon', hex: '#6a1e2b', share: 1 }],
  'shirt2.jpg': [{ id: 'sky_blue', hex: '#8ec3e6', share: 1 }],
  'jeans.jpg': [{ id: 'navy', hex: '#22304f', share: 1 }],
};
const photo = (name: string) => new File(['jpeg'], name, { type: 'image/jpeg' });

beforeEach(() => {
  mock.from.mockReset();
  mock.bucket.upload.mockClear();
  mock.process.mockImplementation((file) => {
    const name = (file as File).name;
    const colors = COLORS[name];
    return colors
      ? Promise.resolve(processed(colors))
      : Promise.reject(new PhotoError('That file isn’t a photo.'));
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  sessionStorage.clear();
});
afterEach(cleanup);

function renderBulk() {
  return renderApp('/closet/bulk', {
    auth: authStates.signedIn(),
    profile: fakeProfile(),
    items: [],
  });
}
const insertedRows = (calls: { method: string; args: unknown[] }[]) =>
  calls
    .filter((call) => call.method === 'insert')
    .map((call) => call.args[0] as Record<string, unknown>);
/** The heading shows while the photo is still being prepared; the Save button only once it's ready. */
async function waitForCard(position: number, total: number) {
  await screen.findByRole('heading', { name: `Photo ${String(position)} of ${String(total)}` });
  await screen.findByRole('button', { name: /^Save & (next|finish)$/ });
}
const checked = (role: 'radio' | 'checkbox', name: string) =>
  screen.getByRole<HTMLInputElement>(role, { name }).checked;

describe('BulkAddPage', () => {
  it('tags a batch card by card: carries the type forward, saves as it goes, skips', async () => {
    const user = userEvent.setup();
    const { query, calls } = fakeQuery({ data: fakeItem(), error: null });
    mock.from.mockReturnValue(query);
    renderBulk();

    await user.upload(screen.getByLabelText('Choose photos'), [
      photo('shirt.jpg'),
      photo('shirt2.jpg'),
      photo('jeans.jpg'),
    ]);

    // Card 1: colours from its photo; no type yet.
    await waitForCard(1, 3);
    expect(checked('checkbox', 'Maroon')).toBe(true);
    await user.click(screen.getByRole('radio', { name: 'Top' }));
    await user.click(screen.getByRole('radio', { name: 'Shirt' }));
    await user.click(screen.getByRole('button', { name: 'Save & next' }));

    // Card 2: type carried over, colours from ITS photo (not the previous one).
    await waitForCard(2, 3);
    expect(checked('radio', 'Shirt')).toBe(true);
    expect(screen.getByText('Shirt, like the last one. Change it if needed.')).toBeTruthy();
    expect(checked('checkbox', 'Sky blue')).toBe(true);
    expect(checked('checkbox', 'Maroon')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Skip' }));

    // Card 3: change the carried type.
    await waitForCard(3, 3);
    await user.click(screen.getByRole('radio', { name: 'Bottom' }));
    await user.click(screen.getByRole('radio', { name: 'Jeans' }));
    await user.click(screen.getByRole('button', { name: 'Save & finish' }));

    expect(await screen.findByRole('heading', { name: 'All done' })).toBeTruthy();
    expect(screen.getByText(/2 items saved, 1 skipped\./)).toBeTruthy();
    expect(insertedRows(calls)).toEqual([
      expect.objectContaining({
        subcategory: 'shirt',
        colors: ['maroon'],
        style_family: 'western',
      }),
      expect.objectContaining({ subcategory: 'jeans', colors: ['navy'] }),
    ]);
    expect(mock.bucket.upload).toHaveBeenCalledTimes(4); // full + thumb for the two saved items
    for (const [path] of mock.bucket.upload.mock.calls as unknown as [string][]) {
      expect(path.startsWith(`${TEST_USER_ID}/`)).toBe(true);
    }
  });

  it('lets a photo that cannot be read be tagged without it', async () => {
    const user = userEvent.setup();
    const { query, calls } = fakeQuery({ data: fakeItem(), error: null });
    mock.from.mockReturnValue(query);
    renderBulk();

    await user.upload(screen.getByLabelText('Choose photos'), [photo('scan.jpg')]);
    expect((await screen.findByRole('alert')).textContent).toContain('That file isn’t a photo.');
    await user.click(screen.getByRole('button', { name: 'Tag without the photo' }));

    await user.click(screen.getByRole('radio', { name: 'Footwear' }));
    await user.click(screen.getByRole('radio', { name: 'Sneakers' }));
    await user.click(screen.getByRole('button', { name: 'Save & finish' }));
    expect(screen.getByText('Pick at least one colour.')).toBeTruthy(); // nothing detected
    await user.click(screen.getByRole('checkbox', { name: 'White' }));
    await user.click(screen.getByRole('button', { name: 'Save & finish' }));

    await screen.findByRole('heading', { name: 'All done' });
    expect(insertedRows(calls)).toEqual([
      expect.objectContaining({ subcategory: 'sneakers', photo_path: null, thumb_path: null }),
    ]);
  });

  it('keeps a failed save for a retry from the summary', async () => {
    const user = userEvent.setup();
    const failed = fakeQuery({ data: null, error: new Error('offline') });
    const ok = fakeQuery({ data: fakeItem(), error: null });
    mock.from.mockReturnValueOnce(failed.query).mockReturnValue(ok.query);
    renderBulk();

    await user.upload(screen.getByLabelText('Choose photos'), [photo('jeans.jpg')]);
    await waitForCard(1, 1);
    await user.click(screen.getByRole('radio', { name: 'Bottom' }));
    await user.click(screen.getByRole('radio', { name: 'Jeans' }));
    await user.click(screen.getByRole('button', { name: 'Save & finish' }));

    const notSaved = await screen.findByRole('list', { name: 'Not saved' });
    expect(within(notSaved).getByText('Couldn’t save. Check your connection.')).toBeTruthy();
    await user.click(within(notSaved).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'All done' })).toBeTruthy();
    expect(insertedRows(ok.calls)).toEqual([expect.objectContaining({ subcategory: 'jeans' })]);
  });

  it('asks before leaving with photos not saved yet', async () => {
    const user = userEvent.setup();
    renderBulk();
    await user.upload(screen.getByLabelText('Choose photos'), [
      photo('shirt.jpg'),
      photo('jeans.jpg'),
    ]);
    await screen.findByRole('heading', { name: 'Photo 1 of 2' });

    await user.click(screen.getByRole('button', { name: 'Exit' }));
    const confirm = screen.getByRole('group', { name: 'Confirm exit' });
    expect(confirm.textContent).toContain('2 photos aren’t saved yet');
    await user.click(within(confirm).getByRole('button', { name: 'Keep going' }));
    expect(screen.queryByRole('group', { name: 'Confirm exit' })).toBeNull();

    // The batch is remembered (this tab only) in case the page is reloaded.
    await waitFor(() => {
      expect(sessionStorage.getItem(`wardrobe:bulk-add:${TEST_USER_ID}`)).toContain('shirt.jpg');
    });
  });

  it('says which photos were not saved when the last batch stopped early', () => {
    sessionStorage.setItem(
      `wardrobe:bulk-add:${TEST_USER_ID}`,
      JSON.stringify({ total: 3, saved: 1, unsaved: ['IMG_2.jpg', 'IMG_3.jpg'] }),
    );
    renderBulk();
    expect(screen.getByText('Your last batch stopped early: 1 of 3 saved.')).toBeTruthy();
    expect(screen.getByText(/Not saved: IMG_2.jpg, IMG_3.jpg/)).toBeTruthy();
  });
});
