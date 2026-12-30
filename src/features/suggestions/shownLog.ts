/**
 * Remembers which suggestion screens (Today and Plan) were already logged to
 * `suggestion_events`, and how the user reacted to each outfit, for the current day.
 *
 * Why: the screens re-run the engine every time they are opened. With unchanged data they show
 * the same three outfits again, and logging them again would fill the training data with
 * duplicate "shown" rows. A screen is identified by source + target date + occasion + outfit
 * keys (its "signature"); `date` below is the day it was SHOWN, which decides when to forget.
 *
 * In localStorage (not sessionStorage) because an installed PWA is often killed and reopened
 * during the day. Only today's entries are kept; sign-out clears it.
 */

export type SuggestionAction = 'shown' | 'worn' | 'liked' | 'skipped';

/** Outfit key → `suggestion_events.id`. */
export type EventIds = Readonly<Record<string, string>>;

interface StoredScreen {
  /** Null until the screen has been logged (or when it never will be: demo outfits). */
  eventIds: EventIds | null;
  actions: Record<string, SuggestionAction>;
}

interface Stored {
  date: string;
  screens: Record<string, StoredScreen>;
}

const STORAGE_KEY = 'wardrobe.shown-log.v1';

/** Inserts in flight, so a second mount (React StrictMode, a quick tab switch) waits for them. */
const pending = new Map<string, Promise<EventIds>>();

function read(date: string): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Stored) : null;
    if (parsed?.date === date && typeof parsed.screens === 'object') return parsed;
  } catch {
    // Corrupt or unavailable storage: start fresh (worst case, a screen is logged twice).
  }
  return { date, screens: {} };
}

function write(stored: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Private mode / quota: logging still works, only the de-duplication is lost.
  }
}

/**
 * Runs `insert` once per screen signature and day. Later calls get the stored (or in-flight)
 * event ids. A failed insert is forgotten, so the next visit tries again.
 */
export function logScreenOnce(
  date: string,
  signature: string,
  insert: () => Promise<EventIds>,
): Promise<EventIds> {
  const stored = read(date).screens[signature]?.eventIds;
  if (stored) return Promise.resolve(stored);
  const inFlight = pending.get(signature);
  if (inFlight) return inFlight;

  const promise = insert().then(
    (eventIds) => {
      const next = read(date);
      next.screens[signature] = { eventIds, actions: next.screens[signature]?.actions ?? {} };
      write(next);
      pending.delete(signature);
      return eventIds;
    },
    (error: unknown) => {
      pending.delete(signature);
      throw error;
    },
  );
  pending.set(signature, promise);
  return promise;
}

/** The event ids for a screen (waits for an insert in flight); null if it was never logged. */
export function eventIdsFor(date: string, signature: string): Promise<EventIds> | null {
  const stored = read(date).screens[signature]?.eventIds;
  if (stored) return Promise.resolve(stored);
  return pending.get(signature) ?? null;
}

export function savedActions(date: string, signature: string): Record<string, SuggestionAction> {
  return { ...read(date).screens[signature]?.actions };
}

/** Saved even for unlogged screens (demo outfits), so the card looks the same on return. */
export function saveAction(
  date: string,
  signature: string,
  outfitKey: string,
  action: SuggestionAction,
) {
  const stored = read(date);
  const screen = (stored.screens[signature] ??= { eventIds: null, actions: {} });
  screen.actions[outfitKey] = action;
  write(stored);
}

/**
 * After a wear log is undone (Wear history → Remove): cards marked "worn" whose pieces were all
 * in that log are "shown" again. A card's key is its core piece ids joined by "+" (the engine's
 * `outfitKey`). Only today's cards are stored, so an older date changes nothing.
 */
export function forgetWornActions(date: string, itemIds: readonly string[]) {
  const stored = read(date);
  const ids = new Set(itemIds);
  let changed = false;
  for (const screen of Object.values(stored.screens)) {
    for (const [key, action] of Object.entries(screen.actions)) {
      if (action === 'worn' && key.split('+').every((id) => ids.has(id))) {
        screen.actions[key] = 'shown';
        changed = true;
      }
    }
  }
  if (changed) write(stored);
}

export function forgetShownScreens() {
  pending.clear();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
