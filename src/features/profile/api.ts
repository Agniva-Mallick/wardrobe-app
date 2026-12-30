import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { rememberAccountDeleted } from '@/features/auth/accountDeletedNotice';
import { useSession } from '@/features/auth/authContext';
import { forgetShownScreens } from '@/features/suggestions/shownLog';
import { forgetCachedPhotos } from '@/lib/photos/photoUrls';
import { supabasePhotoStore } from '@/lib/photos/supabasePhotoStore';
import { supabase } from '@/lib/supabase/client';
import { forgetStoredSession } from '@/lib/supabase/forgetStoredSession';
import type { Profile, ProfileUpdate } from '@/lib/supabase/types';
import { deleteAccount, type DeleteProgress } from './deleteAccount';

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

/**
 * Deletes the account and everything in it (Profile → Delete account), then signs this phone
 * out. `progress` drives the "Deleting photos… 40 of 120" line.
 */
export function useDeleteAccount() {
  const userId = useSession().user.id;
  const [progress, setProgress] = useState<DeleteProgress | null>(null);
  const mutation = useMutation({
    mutationFn: async () => {
      await deleteAccount(
        userId,
        {
          photos: supabasePhotoStore,
          deleteUser: async () => {
            const { error } = await supabase.rpc('delete_account');
            if (error) throw error;
          },
        },
        setProgress,
      );
      rememberAccountDeleted();
      // The server ignores a sign-out for a user that no longer exists and supabase-js then
      // clears this phone; SIGNED_OUT clears the caches (AuthProvider) and the route guard
      // shows the sign-in page. Offline, supabase-js would keep the session, so do it by hand.
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        forgetShownScreens();
        await forgetCachedPhotos();
        forgetStoredSession();
        window.location.replace('/sign-in');
      }
    },
  });
  return { ...mutation, progress };
}
