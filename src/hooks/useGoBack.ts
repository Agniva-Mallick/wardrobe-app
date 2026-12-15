import { useLocation, useNavigate } from 'react-router';

/**
 * Back like the browser's Back button (so the closet keeps its filters, which live in the URL),
 * or to `fallback` when this page was opened directly (a shared link, a reload in a new tab).
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate();
  const location = useLocation();
  // React Router gives the first page of a session the key 'default'.
  const hasHistory = location.key !== 'default';
  return () => {
    if (hasHistory) void navigate(-1);
    else void navigate(fallback, { replace: true });
  };
}
