import { getSubcategory, isWashableSlot } from '@/domain/categories';

interface LaundryItem {
  id: string;
  category: string;
  subcategory: string;
}

/**
 * Items to suggest washing after a wear. Footwear and accessories never go in the wash (their
 * limit is a placeholder 50), so they are left out even if the database says "due".
 */
export function washPromptIds(dueIds: readonly string[], items: readonly LaundryItem[]): string[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return dueIds.filter((id) => {
    const item = byId.get(id);
    return item !== undefined && isWashableSlot(item.category);
  });
}

/**
 * "Back from the wash" (PLAN change 13): things that need ironing (shirts, kurtas, sarees, …,
 * per subcategory) go to the istriwala, everything else straight back into the closet.
 */
export function backFromWash(items: readonly LaundryItem[]): {
  toIroning: string[];
  toClean: string[];
} {
  const toIroning: string[] = [];
  const toClean: string[] = [];
  for (const item of items) {
    if (getSubcategory(item.subcategory)?.needsIroning) toIroning.push(item.id);
    else toClean.push(item.id);
  }
  return { toIroning, toClean };
}
