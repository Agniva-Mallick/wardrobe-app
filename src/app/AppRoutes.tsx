import { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { FullScreenStatus } from '@/components/ui/FullScreenStatus';
import { AuthCallbackPage } from '@/features/auth/AuthCallbackPage';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { SignInPage } from '@/features/auth/SignInPage';
import { RequireProfile } from '@/features/profile/RequireProfile';
import { AppLayout } from './AppLayout';
import { ErrorBoundary } from './ErrorBoundary';
import { lazyPage } from './lazyPage';
import { NotFoundPage } from './NotFoundPage';
import { PageError } from './PageError';
import { ScrollToTop } from './ScrollToTop';

// Everything behind sign-in is downloaded when first opened: a first visit (the sign-in page)
// doesn't pay for the engine, the photo pipeline or bulk add. The service worker then
// precaches every chunk, so later visits are instant and work offline.
const OnboardingPage = lazyPage(
  () => import('@/features/profile/OnboardingPage'),
  'OnboardingPage',
);
const ProfilePage = lazyPage(() => import('@/features/profile/ProfilePage'), 'ProfilePage');
const DeleteAccountPage = lazyPage(
  () => import('@/features/profile/DeleteAccountPage'),
  'DeleteAccountPage',
);
const TodayPage = lazyPage(() => import('@/features/today/TodayPage'), 'TodayPage');
const LogWearPage = lazyPage(() => import('@/features/today/LogWearPage'), 'LogWearPage');
const WearHistoryPage = lazyPage(
  () => import('@/features/today/WearHistoryPage'),
  'WearHistoryPage',
);
const ClosetPage = lazyPage(() => import('@/features/closet/ClosetPage'), 'ClosetPage');
const AddItemPage = lazyPage(() => import('@/features/closet/AddItemPage'), 'AddItemPage');
const ItemDetailPage = lazyPage(() => import('@/features/closet/ItemDetailPage'), 'ItemDetailPage');
const EditItemPage = lazyPage(() => import('@/features/closet/EditItemPage'), 'EditItemPage');
const BulkAddPage = lazyPage(() => import('@/features/closet/BulkAddPage'), 'BulkAddPage');
const PlanPage = lazyPage(() => import('@/features/plan/PlanPage'), 'PlanPage');
const NewPlanPage = lazyPage(() => import('@/features/plan/NewPlanPage'), 'NewPlanPage');
const PrivacyPage = lazyPage(() => import('@/features/legal/PrivacyPage'), 'PrivacyPage');

/**
 * All routes. Kept separate from <BrowserRouter> (in App.tsx) so tests can render them inside a
 * <MemoryRouter> at any URL.
 *
 * public:              /sign-in, /auth/callback, /privacy
 * signed in:           /onboarding
 * signed in + set up:  the four tabs (with the bottom nav); bulk add (full screen)
 */
export function AppRoutes() {
  // Full-screen pages (onboarding, bulk add) load here; tab pages load inside AppLayout, so the
  // bottom nav stays put while a tab's code downloads.
  return (
    <ErrorBoundary fallback={<PageError />}>
      <ScrollToTop />
      <Suspense fallback={<FullScreenStatus label="Loading…" />}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          {/* Public: readable before signing in (and linked from the store listing later). */}
          <Route path="/privacy" element={<PrivacyPage />} />

          <Route element={<RequireAuth />}>
            <Route path="/onboarding" element={<OnboardingPage />} />

            <Route element={<RequireProfile />}>
              {/* Full screen, no bottom nav: a stray tab tap mustn't lose a half-tagged batch. */}
              <Route path="closet/bulk" element={<BulkAddPage />} />
              <Route element={<AppLayout />}>
                <Route index element={<Navigate to="/today" replace />} />
                <Route path="today" element={<TodayPage />} />
                <Route path="today/log" element={<LogWearPage />} />
                <Route path="today/history" element={<WearHistoryPage />} />
                <Route path="closet" element={<ClosetPage />} />
                <Route path="closet/new" element={<AddItemPage />} />
                <Route path="closet/:itemId" element={<ItemDetailPage />} />
                <Route path="closet/:itemId/edit" element={<EditItemPage />} />
                <Route path="plan" element={<PlanPage />} />
                <Route path="plan/new" element={<NewPlanPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="profile/delete" element={<DeleteAccountPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
