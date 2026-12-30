// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemDisplayName } from '@/domain/itemName';
import { fakeItem } from '@/test/fakes';
import { ShareOutfit } from './ShareOutfit';

const { drawOutfitCollage, signUrl } = vi.hoisted(() => ({
  drawOutfitCollage: vi.fn(),
  signUrl: vi.fn(),
}));
// jsdom has no canvas: the drawing is replaced; collageData.test.ts covers the layout.
vi.mock('./outfitCollage', () => ({ drawOutfitCollage }));
vi.mock('@/lib/photos/photoUrls', () => ({ photoUrls: { get: signUrl } }));

const kurta = fakeItem({
  photo_path: 'user/kurta-1.webp',
  thumb_path: 'user/kurta-1-thumb.webp',
  color_hex: ['#1f2a48'],
});
const jeans = fakeItem({
  category: 'bottom',
  subcategory: 'jeans',
  colors: ['blue'],
  color_hex: ['#3b5b8c'],
});
const itemsById = new Map([
  [kurta.id, kurta],
  [jeans.id, jeans],
]);
const pieces = [
  { id: kurta.id, fallbackName: 'kurta' },
  { id: jeans.id, fallbackName: 'jeans' },
  { id: 'deleted-item', fallbackName: 'Old sandals' },
];
const names = [itemDisplayName(kurta), itemDisplayName(jeans), 'Old sandals'];

const share = vi.fn<(data: ShareData) => Promise<void>>();
const canShare = vi.fn<(data: ShareData) => boolean>();

function setShareSupport(supported: boolean) {
  for (const [name, fn] of [
    ['share', share],
    ['canShare', canShare],
  ] as const) {
    if (supported) Object.defineProperty(navigator, name, { value: fn, configurable: true });
    else Reflect.deleteProperty(navigator, name);
  }
}

function renderShare() {
  render(
    <ShareOutfit
      title="Outfit for College"
      subtitle="Thu, 31 Dec"
      date="2026-12-31"
      pieces={pieces}
      itemsById={itemsById}
    />,
  );
  return screen.getByRole('button', { name: 'Share' });
}

beforeEach(() => {
  drawOutfitCollage.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  signUrl.mockImplementation((path: string) => Promise.resolve(`https://signed.test/${path}`));
  canShare.mockReturnValue(true);
  share.mockResolvedValue(undefined);
  setShareSupport(true);
});

afterEach(() => {
  cleanup();
  setShareSupport(false);
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('ShareOutfit', () => {
  it('draws the picture from the full photos and opens the share sheet', async () => {
    const user = userEvent.setup();
    await user.click(renderShare());

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });
    // The 800px photo, not the blurry thumbnail; no photo = the item's colours.
    expect(signUrl).toHaveBeenCalledWith('user/kurta-1.webp');
    expect(drawOutfitCollage).toHaveBeenCalledWith({
      title: 'Outfit for College',
      subtitle: 'Thu, 31 Dec',
      pieces: [
        {
          name: names[0],
          photoUrl: 'https://signed.test/user/kurta-1.webp',
          colorHex: ['#1f2a48'],
        },
        { name: names[1], photoUrl: null, colorHex: ['#3b5b8c'] },
        { name: 'Old sandals', photoUrl: null, colorHex: [] },
      ],
    });
    const data = share.mock.calls[0]?.[0];
    const file = data?.files?.[0];
    expect(file?.name).toBe('outfit-2026-12-31.jpg');
    expect(file?.type).toBe('image/jpeg');
    expect(data?.title).toBe('Outfit for College');
    expect(data?.text).toBe(`Outfit for College: ${names.join(', ')}`);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('downloads the picture where files cannot be shared', async () => {
    setShareSupport(false);
    const createObjectURL = vi.fn(() => 'blob:outfit');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const user = userEvent.setup();
    await user.click(renderShare());

    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'Picture saved to your downloads.',
    );
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(File));
    expect(click).toHaveBeenCalledTimes(1);
    expect(share).not.toHaveBeenCalled();
  });

  it('treats closing the share sheet as nothing happened', async () => {
    share.mockRejectedValueOnce(new DOMException('Share canceled', 'AbortError'));
    const user = userEvent.setup();
    await user.click(renderShare());

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Share' })).toHaveProperty('disabled', false);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks for one more tap when the browser refuses a late share', async () => {
    share.mockRejectedValueOnce(
      new DOMException('Must be handling a user gesture', 'NotAllowedError'),
    );
    const user = userEvent.setup();
    await user.click(renderShare());

    await user.click(await screen.findByRole('button', { name: 'Send picture' }));
    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(2);
    });
    // The picture is made once and sent as it is.
    expect(drawOutfitCollage).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[1]?.[0].files?.[0]).toBe(share.mock.calls[0]?.[0].files?.[0]);
    expect(await screen.findByRole('button', { name: 'Share' })).toBeTruthy();
  });

  it('says so when the picture cannot be made', async () => {
    drawOutfitCollage.mockRejectedValueOnce(new Error('Could not make the picture'));
    const user = userEvent.setup();
    await user.click(renderShare());

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      "Couldn't make the picture. Try again.",
    );
    expect(share).not.toHaveBeenCalled();
  });

  it('uses the colours when a photo link cannot be signed', async () => {
    signUrl.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    await user.click(renderShare());

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });
    const input = drawOutfitCollage.mock.calls[0]?.[0] as { pieces: { photoUrl: string | null }[] };
    expect(input.pieces.map((piece) => piece.photoUrl)).toEqual([null, null, null]);
  });
});
