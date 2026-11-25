import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/features/auth/authContext';
import { supabase } from '@/lib/supabase/client';
import type { Profile, ProfileUpdate } from '@/lib/supabase/types';

export const profileKeys = {
  detail: (userId: string) => ['profile', userId] as const,
};

/** Onboarding is done once we know who they are and where they are (for weather). */
export function isProfileComplete(profile: Profile): boolean {
  return profile.display_name !== null && profile.city !== null;
}

export function useProfile() {
  const userId = useSession().user.id;
  return useQuery({
    queryKey: profileKeys.detail(userId),
    queryFn: async () => {
      // RLS returns only the caller's row; the explicit filter just makes the intent obvious.
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (error) throw error;
      return data;
    },
  });
}

/** The fields the profile/onboarding forms may change. */
export type EditableProfile = Pick<
  ProfileUpdate,
  'display_name' | 'city' | 'lat' | 'lon' | 'default_occasion'
>;

export function useUpdateProfile() {
  const userId = useSession().user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: EditableProfile) => {
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', userId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKeys.detail(userId), profile);
    },
  });
}
