import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { IsoDate } from '@/engine/types';
import { useSession } from '@/features/auth/authContext';
import { itemKeys } from '@/features/closet/api';
import { suggestionKeys } from '@/features/suggestions/api';
import { supabase } from '@/lib/supabase/client';
import type { Item } from '@/lib/supabase/types';

interface LogWearInput {
  itemIds: readonly string[];
  wornOn: IsoDate;
  occasion: string | null;
  /** The saved outfit being worn (a plan), so the log links to it. */
  outfitId?: string;
}

/**
 * "Wore it" / "Log what I wore" → the `log_wear()` function (one transaction: the log, its items
 * and each item's counters; at most once per item per day). Optimistic: the closet shows the new
 * "last worn" at once. Returns the items now due for a wash.
 */
export function useLogWear() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemIds, wornOn, occasion, outfitId }: LogWearInput) => {
      const { data, error } = await supabase.rpc('log_wear', {
        p_item_ids: [...itemIds],
        p_worn_on: wornOn,
        ...(occasion ? { p_occasion: occasion } : {}),
        ...(outfitId ? { p_outfit_id: outfitId } : {}),
      });
      if (error) throw error;
      const row = data[0];
      return {
        // Null when every item was already logged for that day (a double tap is harmless).
        wearLogId: (row?.wear_log_id as string | null | undefined) ?? null,
        dueForWash: row?.due_for_wash ?? [],
      };
    },
    onMutate: async ({ itemIds, wornOn }) => {
      await queryClient.cancelQueries({ queryKey: itemKeys.all(userId) });
      const worn = new Set(itemIds);
      queryClient.setQueryData<Item[]>(itemKeys.all(userId), (items) =>
        items?.map((item) => {
          // Same rule as the database: an item counts once per day.
          if (!worn.has(item.id) || item.last_worn_on === wornOn) return item;
          return {
            ...item,
            wear_count: item.wear_count + 1,
            wears_since_wash: item.wears_since_wash + 1,
            last_worn_on:
              item.last_worn_on && item.last_worn_on > wornOn ? item.last_worn_on : wornOn,
          };
        }),
      );
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(userId) });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: suggestionKeys.history(userId) });
    },
  });
}
