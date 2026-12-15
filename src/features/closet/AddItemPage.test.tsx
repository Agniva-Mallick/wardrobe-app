// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ProcessPhotoModule from '@/lib/photos/processPhoto';
import type { ProcessedPhoto } from '@/lib/photos/processPhoto';
import { authStates, fakeItem, fakeProfile, fakeQuery, TEST_USER_ID } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

const mock = await vi.hoisted(async () => {
  const { createSupabaseMock } = await import('@/test/supabaseMock');
  return {
    ...createSupabaseMock(),
    processPhoto: vi.fn<(file: Blob) => Promise<ProcessedPhoto>>(),
  };
});
vi.mock('@/lib/supabase/client', () => ({ supabase: mock.client }));
// Canvas isn't available in jsdom; the real pipeline is tested in src/lib/photos.
vi.mock('@/lib/photos/processPhoto', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessPhotoModule>()),
  processPhoto: mock.processPhoto,
}));

const processed: ProcessedPhoto = {
  full: { blob: new Blob(['full'], { type: 'image/webp' }), width: 600, height: 800 },
  thumb: { blob: new Blob(['thumb'], { type: 'image/webp' }), width: 192, height: 256 },
  colors: [
    { id: 'maroon', hex: '#6a1e2b', share: 0.7 },
    { id: 'mustard', hex: '#cc9f2a', share: 0.3 },
  ],
  originalBytes: 3_000_000,
};

beforeEach(() => {
  mock.from.mockReset();
  mock.bucket.upload.mockClear();
  mock.processPhoto.mockResolvedValue(processed);
});
afterEach(cleanup);

function renderAdd() {
  renderApp('/closet/new', { auth: authStates.signedIn(), profile: fakeProfile(), items: [] });
}

describe('AddItemPage', () => {
  it('without a photo: asks for a type and a colour, then saves the row', async () => {
    const user = userEvent.setup();
    const saved = fakeItem({ subcategory: 'kurta', colors: ['navy'], fabric: null });
    const { query, calls } = fakeQuery({ data: saved, error: null });
    mock.from.mockReturnValue(query);
    renderAdd();

    await user.click(screen.getByRole('button', { name: 'Continue without a photo' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Pick what it is.')).toBeTruthy();
    expect(screen.getByText('Pick at least one colour.')).toBeTruthy();
    expect(calls).toEqual([]);

    await user.click(screen.getByRole('radio', { name: 'Top' }));
    await user.click(screen.getByRole('radio', { name: 'Kurta' }));
    await user.click(screen.getByRole('checkbox', { name: 'Navy' }));
    expect(screen.getByRole('textbox', { name: /Name/ }).getAttribute('placeholder')).toBe(
      'Navy kurta',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(calls[0]?.method).toBe('insert');
    });
    expect(calls[0]?.args[0]).toMatchObject({
      category: 'top',
      subcategory: 'kurta',
      colors: ['navy'],
      style_family: 'ethnic', // pre-filled from the type
      photo_path: null,
      thumb_path: null,
    });
    expect(mock.bucket.upload).not.toHaveBeenCalled();
    // Lands on the new item's page.
    expect(await screen.findByRole('heading', { level: 1, name: 'Navy kurta' })).toBeTruthy();
  });

  it('with a photo: pre-selects the detected colours, uploads both files, then inserts', async () => {
    const user = userEvent.setup();
    const { query, calls } = fakeQuery({ data: fakeItem(), error: null });
    mock.from.mockReturnValue(query);
    renderAdd();

    const photo = new File(['jpeg bytes'], 'IMG_0001.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Choose from gallery'), photo);

    expect(mock.processPhoto).toHaveBeenCalledWith(photo);
    // Processing finishes after the upload event (FileReader is async): wait for the tag step.
    expect(
      (await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Maroon' })).checked,
    ).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Mustard' }).checked).toBe(true);

    await user.click(screen.getByRole('radio', { name: 'One-piece / set' }));
    await user.click(screen.getByRole('radio', { name: 'Saree' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(calls[0]?.method).toBe('insert');
    });
    const uploads = mock.bucket.upload.mock.calls as unknown as [string, Blob][];
    expect(uploads.map(([path]) => path)).toEqual([
      expect.stringMatching(new RegExp(`^${TEST_USER_ID}/[0-9a-f-]{36}-[0-9a-f]{8}\\.webp$`)),
      expect.stringMatching(new RegExp(`^${TEST_USER_ID}/[0-9a-f-]{36}-[0-9a-f]{8}-thumb\\.webp$`)),
    ]);
    const row = calls[0]?.args[0] as Record<string, unknown>;
    expect(row).toMatchObject({
      subcategory: 'saree',
      colors: ['maroon', 'mustard'],
      color_hex: ['#6a1e2b', '#cc9f2a'], // the measured shades, not the palette ones
      photo_path: uploads[0]?.[0],
      thumb_path: uploads[1]?.[0],
    });
    // The row's id is the one in the file names (known before the insert).
    expect(uploads[0]?.[0]).toContain(`/${String(row.id)}-`);
  });

  it('shows a readable message when the photo cannot be used', async () => {
    const user = userEvent.setup();
    const { PhotoError } = await import('@/lib/photos/processPhoto');
    mock.processPhoto.mockRejectedValue(new PhotoError('That file isn’t a photo.'));
    renderAdd();

    await user.upload(
      screen.getByLabelText('Choose from gallery'),
      new File(['x'], 'scan.jpg', { type: 'image/jpeg' }),
    );
    expect((await screen.findByRole('alert')).textContent).toBe('That file isn’t a photo.');
  });
});
