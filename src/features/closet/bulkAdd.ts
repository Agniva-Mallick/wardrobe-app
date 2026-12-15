import type { ProcessedPhoto } from '@/lib/photos/processPhoto';
import type { DefaultedField, ItemDraft } from './itemDraft';

/** Photos per batch. Bigger batches are fine to repeat; this bounds memory on low-end phones. */
export const MAX_BATCH = 60;

/**
 * One picked photo's journey: processing → ready (tag it) → saving → saved,
 * or failed (couldn't read the photo) / skipped / save_failed (retry from the summary).
 */
export type EntryStatus =
  'processing' | 'ready' | 'failed' | 'saving' | 'saved' | 'save_failed' | 'skipped';

export interface BulkEntry {
  key: string;
  fileName: string;
  status: EntryStatus;
  /** Dropped once saved or skipped, to free memory during a long batch. */
  processed: ProcessedPhoto | null;
  /** Small data: URL of the thumbnail, kept for the summary. */
  previewUrl: string | null;
  error: string | null;
  /** What the user tagged (kept for a retry if the save fails). */
  draft: ItemDraft | null;
}

export type BulkAction =
  | { type: 'added'; entries: { key: string; fileName: string }[] }
  | { type: 'processed'; key: string; processed: ProcessedPhoto; previewUrl: string }
  | { type: 'processFailed'; key: string; message: string }
  | { type: 'withoutPhoto'; key: string }
  | { type: 'saving'; key: string; draft: ItemDraft }
  | { type: 'saved'; key: string }
  | { type: 'saveFailed'; key: string; message: string }
  | { type: 'skipped'; key: string };

/** Which statuses each action may move an entry out of (late or repeated events are ignored). */
const FROM: Record<BulkAction['type'], readonly EntryStatus[]> = {
  added: [],
  processed: ['processing'],
  processFailed: ['processing'],
  withoutPhoto: ['failed'],
  saving: ['ready', 'save_failed'],
  saved: ['saving'],
  saveFailed: ['saving'],
  skipped: ['processing', 'ready', 'failed', 'save_failed'],
};

export function bulkReducer(entries: BulkEntry[], action: BulkAction): BulkEntry[] {
  if (action.type === 'added') {
    return [
      ...entries,
      ...action.entries.map(({ key, fileName }): BulkEntry => ({
        key,
        fileName,
        status: 'processing',
        processed: null,
        previewUrl: null,
        error: null,
        draft: null,
      })),
    ];
  }
  return entries.map((entry) => {
    if (entry.key !== action.key || !FROM[action.type].includes(entry.status)) return entry;
    switch (action.type) {
      case 'processed':
        return {
          ...entry,
          status: 'ready',
          processed: action.processed,
          previewUrl: action.previewUrl,
        };
      case 'processFailed':
        return { ...entry, status: 'failed', error: action.message };
      case 'withoutPhoto':
        return { ...entry, status: 'ready', error: null };
      case 'saving':
        return { ...entry, status: 'saving', draft: action.draft, error: null };
      case 'saved':
        return { ...entry, status: 'saved', processed: null };
      case 'saveFailed':
        return { ...entry, status: 'save_failed', error: action.message };
      case 'skipped':
        return { ...entry, status: 'skipped', processed: null };
    }
  });
}

/** The card to show: the first photo still waiting for the user (in the order picked). */
export function currentEntry(entries: readonly BulkEntry[]): BulkEntry | null {
  return (
    entries.find(
      (entry) =>
        entry.status === 'processing' || entry.status === 'ready' || entry.status === 'failed',
    ) ?? null
  );
}

export function countByStatus(entries: readonly BulkEntry[]): Record<EntryStatus, number> {
  const counts: Record<EntryStatus, number> = {
    processing: 0,
    ready: 0,
    failed: 0,
    saving: 0,
    saved: 0,
    save_failed: 0,
    skipped: 0,
  };
  for (const entry of entries) counts[entry.status] += 1;
  return counts;
}

/** Photos that would be lost if the page closed now (anything not saved or skipped). */
export function unsavedFileNames(entries: readonly BulkEntry[]): string[] {
  return entries
    .filter((entry) => entry.status !== 'saved' && entry.status !== 'skipped')
    .map((entry) => entry.fileName);
}

/** What the next card starts from (see carryForward in itemDraft.ts). */
export interface Carried {
  draft: ItemDraft;
  touched: DefaultedField[];
}

// ---- "Your last batch stopped early" note, kept in sessionStorage (this tab only) ----

export interface InterruptedBatch {
  total: number;
  saved: number;
  unsaved: string[];
}

const resumeKey = (userId: string) => `wardrobe:bulk-add:${userId}`;

/** Storage can throw (private mode, quota): the note is a convenience, never an error. */
export function rememberBatch(userId: string, entries: readonly BulkEntry[]): void {
  try {
    const unsaved = unsavedFileNames(entries);
    if (unsaved.length === 0) {
      sessionStorage.removeItem(resumeKey(userId));
      return;
    }
    const batch: InterruptedBatch = {
      total: entries.length,
      saved: countByStatus(entries).saved,
      unsaved,
    };
    sessionStorage.setItem(resumeKey(userId), JSON.stringify(batch));
  } catch {
    // ignore
  }
}

export function readInterruptedBatch(userId: string): InterruptedBatch | null {
  try {
    const raw = sessionStorage.getItem(resumeKey(userId));
    if (raw === null) return null;
    const value = JSON.parse(raw) as Partial<InterruptedBatch>;
    if (typeof value.total !== 'number' || typeof value.saved !== 'number') return null;
    if (!Array.isArray(value.unsaved) || value.unsaved.length === 0) return null;
    return { total: value.total, saved: value.saved, unsaved: value.unsaved.map(String) };
  } catch {
    return null;
  }
}

export function forgetBatch(userId: string): void {
  try {
    sessionStorage.removeItem(resumeKey(userId));
  } catch {
    // ignore
  }
}
