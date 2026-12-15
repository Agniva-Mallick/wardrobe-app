import { describe, expect, it } from 'vitest';
import type { ProcessedPhoto } from '@/lib/photos/processPhoto';
import {
  bulkReducer,
  countByStatus,
  currentEntry,
  unsavedFileNames,
  type BulkAction,
  type BulkEntry,
} from './bulkAdd';
import { carryForward, emptyDraft, withSubcategory } from './itemDraft';

const processed = {} as ProcessedPhoto; // contents don't matter to the reducer
const draft = withSubcategory(emptyDraft(), 'shirt', new Set());

function run(...actions: BulkAction[]): BulkEntry[] {
  return actions.reduce<BulkEntry[]>(bulkReducer, []);
}
const added: BulkAction = {
  type: 'added',
  entries: [
    { key: 'a', fileName: 'a.jpg' },
    { key: 'b', fileName: 'b.jpg' },
    { key: 'c', fileName: 'c.jpg' },
  ],
};
const statuses = (entries: BulkEntry[]) => entries.map((entry) => entry.status);

describe('bulkReducer', () => {
  it('walks a photo through processing → ready → saving → saved and frees its blobs', () => {
    const entries = run(
      added,
      { type: 'processed', key: 'a', processed, previewUrl: 'data:a' },
      { type: 'saving', key: 'a', draft },
      { type: 'saved', key: 'a' },
    );
    expect(statuses(entries)).toEqual(['saved', 'processing', 'processing']);
    expect(entries[0]).toMatchObject({ processed: null, previewUrl: 'data:a', draft });
  });

  it('ignores late or repeated events (a result for a photo the user already skipped)', () => {
    const entries = run(
      added,
      { type: 'skipped', key: 'b' },
      { type: 'processed', key: 'b', processed, previewUrl: 'data:b' },
      { type: 'saved', key: 'c' }, // c was never being saved
    );
    expect(statuses(entries)).toEqual(['processing', 'skipped', 'processing']);
    expect(entries[1]?.processed).toBeNull();
  });

  it('lets a photo that could not be read be tagged without it, and a failed save be retried', () => {
    const entries = run(
      added,
      { type: 'processFailed', key: 'a', message: 'That file isn’t a photo.' },
      { type: 'withoutPhoto', key: 'a' },
      { type: 'saving', key: 'a', draft },
      { type: 'saveFailed', key: 'a', message: 'offline' },
    );
    expect(entries[0]).toMatchObject({ status: 'save_failed', error: 'offline', draft });
    const retried = bulkReducer(entries, { type: 'saving', key: 'a', draft });
    expect(retried[0]).toMatchObject({ status: 'saving', error: null });
  });
});

describe('selectors', () => {
  it('shows the first photo still waiting for the user, in the order picked', () => {
    const entries = run(
      added,
      { type: 'processed', key: 'b', processed, previewUrl: '' }, // b finished first…
    );
    expect(currentEntry(entries)?.key).toBe('a'); // …but a is still shown first
    const later = run(added, { type: 'skipped', key: 'a' }, { type: 'skipped', key: 'b' });
    expect(currentEntry(later)?.key).toBe('c');
    expect(
      currentEntry(
        run(added, ...['a', 'b', 'c'].map((key) => ({ type: 'skipped', key }) as const)),
      ),
    ).toBeNull();
  });

  it('counts statuses and lists what would be lost on a reload', () => {
    const entries = run(
      added,
      { type: 'processed', key: 'a', processed, previewUrl: '' },
      { type: 'saving', key: 'a', draft },
      { type: 'skipped', key: 'b' },
    );
    expect(countByStatus(entries)).toMatchObject({
      saving: 1,
      skipped: 1,
      processing: 1,
      saved: 0,
    });
    expect(unsavedFileNames(entries)).toEqual(['a.jpg', 'c.jpg']); // a is still uploading
  });
});

describe('carryForward', () => {
  it('keeps the type and fine-tune values, resets what describes one item', () => {
    const previous = {
      ...withSubcategory(emptyDraft(), 'jeans', new Set()),
      formality: 3 as const,
      colors: [{ id: 'navy' as const, hex: '#1f2a48' }],
      name: 'Old Levi’s',
      fabric: 'denim' as const,
      favorite: true,
      occasionTags: ['college' as const],
    };
    expect(carryForward(previous)).toEqual({
      ...emptyDraft(),
      slot: 'bottom',
      subcategory: 'jeans',
      style: 'western',
      formality: 3,
      warmth: previous.warmth,
      wearsBeforeWash: previous.wearsBeforeWash,
    });
  });
});
