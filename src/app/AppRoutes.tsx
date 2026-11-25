import { Navigate, Route, Routes } from 'react-router';
import { ClosetPage } from '@/features/closet/ClosetPage';
import { PlanPage } from '@/features/plan/PlanPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { TodayPage } from '@/features/today/TodayPage';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';

/**
 * All routes. Kept separate from <BrowserRouter> (in App.tsx) so tests can render
 * them inside a <MemoryRouter> at any URL.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/today" replace />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="closet" element={<ClosetPage />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
