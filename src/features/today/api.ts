import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays } from '@/engine/dates';
import type { IsoDate } from '@/engine/types';
import { useSession } from '@/features/auth/authContext';
import { itemKeys } from '@/features/closet/api';
import { suggestionKeys } from '@/features/suggestions/api';
import { forgetWornActions } from '@/features/suggestions/shownLog';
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
      void queryClient.invalidateQueries({ queryKey: wearLogKeys.recent(userId) });
    },
  });
}

/** How far back "Wear history" goes (the engine looks back about as far). */
export const WEAR_LOG_DAYS = 60;

export const wearLogKeys = {
  recent: (userId: string) => ['wear-logs', userId] as const,
};

/** One logged outfit (or single piece) in "Wear history". */
export interface WearLog {
  id: string;
  wornOn: IsoDate;
  occasion: string | null;
  itemIds: string[];
}

/** The last ~2 months of wear logs, newest first (one request, pieces embedded). */
export function useWearLogs(today: IsoDate) {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: wearLogKeys.recent(userId),
    queryFn: async (): Promise<WearLog[]> => {
      const { data, error } = await supabase
        .from('wear_logs')
        .select('id, worn_on, occasion, wear_log_items(item_id)')
        .gte('worn_on', addDays(today, -WEAR_LOG_DAYS))
        .order('worn_on', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map((log) => ({
        id: log.id,
        wornOn: log.worn_on,
        occasion: log.occasion,
        itemIds: log.wear_log_items.map((entry) => entry.item_id),
      }));
    },
  });
}

/**
 * "Remove" in Wear history → `unlog_wear()` (one transaction: the log goes, each piece's wear
 * and wash counts go down by one, "last worn" falls back, a "worn" suggestion is "shown"
 * again). The log leaves the list once the database confirms; the closet is refetched.
 */
export function useUnlogWear() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (log: WearLog) => {
      const { error } = await supabase.rpc('unlog_wear', { p_wear_log_id: log.id });
      if (error) throw error;
    },
    onSuccess: (_data, log) => {
      // Not optimistic: if the undo fails, the card stays and says why.
      queryClient.setQueryData<WearLog[]>(wearLogKeys.recent(userId), (logs) =>
        logs?.filter((existing) => existing.id !== log.id),
      );
      // Today's card for that outfit shouldn't still say "Logged for today".
      forgetWornActions(log.wornOn, log.itemIds);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: wearLogKeys.recent(userId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(userId) });
      void queryClient.invalidateQueries({ queryKey: suggestionKeys.history(userId) });
    },
  });
}
