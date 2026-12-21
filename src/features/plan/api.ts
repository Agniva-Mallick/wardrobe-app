import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IsoDate } from '@/engine/types';
import { useSession } from '@/features/auth/authContext';
import { supabase } from '@/lib/supabase/client';
import { plansFromRows, type Plan } from './planData';

export const planKeys = {
  all: (userId: string) => ['plans', userId] as const,
  upcoming: (userId: string, today: IsoDate) => ['plans', userId, today] as const,
};

/**
 * Plans from today on, soonest first, each with its outfit's pieces (one request). Past plans
 * simply drop off; they stay in the database with their outfit.
 */
export function usePlans(today: IsoDate) {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: planKeys.upcoming(userId, today),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('planned_events')
        .select('id, event_date, occasion, title, outfit_id, outfits(outfit_items(item_id, role))')
        .gte('event_date', today)
        .order('event_date', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return plansFromRows(data);
    },
  });
}

interface SavePlanInput {
  date: IsoDate;
  occasion: string;
  itemIds: readonly string[];
  title: string | null;
}

/**
 * Saves an outfit for a date: `save_plan()` writes the outfit, its pieces and the event in ONE
 * transaction (three inserts from the phone could fail halfway and leave an orphan outfit).
 * Returns the new plan's id.
 */
export function useSavePlan() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, occasion, itemIds, title }: SavePlanInput) => {
      const { data, error } = await supabase.rpc('save_plan', {
        p_event_date: date,
        p_occasion: occasion,
        p_item_ids: [...itemIds],
        ...(title?.trim() ? { p_title: title.trim() } : {}),
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: planKeys.all(userId) });
    },
  });
}

/** Deletes a plan (and its outfit, unless a wear log points at it). Optimistic. */
export function useDeletePlan() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (planId: string) => {
      const { error } = await supabase.rpc('delete_plan', { p_event_id: planId });
      if (error) throw error;
    },
    onMutate: async (planId) => {
      await queryClient.cancelQueries({ queryKey: planKeys.all(userId) });
      queryClient.setQueriesData<Plan[]>({ queryKey: planKeys.all(userId) }, (plans) =>
        plans?.filter((plan) => plan.id !== planId),
      );
    },
    // On failure, show the truth again (the plan may or may not be gone).
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: planKeys.all(userId) });
    },
  });
}
