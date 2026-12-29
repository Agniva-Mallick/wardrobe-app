import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import { BottomNav } from './BottomNav';
import { ErrorBoundary } from './ErrorBoundary';
import { PageError } from './PageError';
import { PageLoading } from './PageLoading';

/** Phone-width column with the page on top and the tab bar fixed at the bottom. */
export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      {/* env(safe-area-inset-*) keeps content clear of the notch and the gesture bar
          when installed (needs viewport-fit=cover in index.html). */}
      <main className="flex-1 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(5rem+env(safe-area-inset-bottom))]">
        {/* Keyed by path: a page that crashed doesn't stay crashed when you open another tab. */}
        <ErrorBoundary key={pathname} fallback={<PageError />}>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <BottomNav />
    </div>
  );
}
