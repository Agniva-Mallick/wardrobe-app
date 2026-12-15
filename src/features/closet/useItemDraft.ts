import { useState } from 'react';
import type { SubcategoryId } from '@/domain/categories';
import {
  DEFAULTED_FIELDS,
  withSubcategory,
  type DefaultedField,
  type ItemDraft,
} from './itemDraft';

const isDefaulted = (key: string): key is DefaultedField =>
  (DEFAULTED_FIELDS as readonly string[]).includes(key);

/**
 * Form state for tagging an item. Remembers which pre-filled fields the user changed by hand,
 * so picking a different type later ("oh, it's a kurti, not a kurta") refreshes the defaults
 * without overwriting the user's own choices.
 */
export function useItemDraft(
  initial: () => ItemDraft,
  initiallyTouched: readonly DefaultedField[] = [],
) {
  const [draft, setDraft] = useState(initial);
  const [touched, setTouched] = useState<ReadonlySet<DefaultedField>>(
    () => new Set(initiallyTouched),
  );

  function update<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    if (isDefaulted(key)) setTouched((current) => new Set(current).add(key));
  }

  function setSubcategory(id: SubcategoryId) {
    setDraft((current) => withSubcategory(current, id, touched));
  }

  function reset(next: ItemDraft) {
    setDraft(next);
    setTouched(new Set());
  }

  return { draft, touched, update, setSubcategory, reset };
}

export type ItemDraftState = ReturnType<typeof useItemDraft>;
