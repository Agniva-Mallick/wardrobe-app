import { Navigate, Route, Routes } from 'react-router';
import { AuthCallbackPage } from '@/features/auth/AuthCallbackPage';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { SignInPage } from '@/features/auth/SignInPage';
import { AddItemPage } from '@/features/closet/AddItemPage';
import { BulkAddPage } from '@/features/closet/BulkAddPage';
import { ClosetPage } from '@/features/closet/ClosetPage';
import { EditItemPage } from '@/features/closet/EditItemPage';
import { ItemDetailPage } from '@/features/closet/ItemDetailPage';
import { NewPlanPage } from '@/features/plan/NewPlanPage';
import { PlanPage } from '@/features/plan/PlanPage';
import { OnboardingPage } from '@/features/profile/OnboardingPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { RequireProfile } from '@/features/profile/RequireProfile';
import { LogWearPage } from '@/features/today/LogWearPage';
import { TodayPage } from '@/features/today/TodayPage';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';

/**
 * All routes. Kept separate from <BrowserRouter> (in App.tsx) so tests can render them inside a
 * <MemoryRouter> at any URL.
 *
 * public:              /sign-in, /auth/callback
 * signed in:           /onboarding
 * signed in + set up:  the four tabs (with the bottom nav); bulk add (full screen)
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />

        <Route element={<RequireProfile />}>
          {/* Full screen, no bottom nav: a stray tab tap mustn't lose a half-tagged batch. */}
          <Route path="closet/bulk" element={<BulkAddPage />} />
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/today" replace />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="today/log" element={<LogWearPage />} />
            <Route path="closet" element={<ClosetPage />} />
            <Route path="closet/new" element={<AddItemPage />} />
            <Route path="closet/:itemId" element={<ItemDetailPage />} />
            <Route path="closet/:itemId/edit" element={<EditItemPage />} />
            <Route path="plan" element={<PlanPage />} />
            <Route path="plan/new" element={<NewPlanPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
