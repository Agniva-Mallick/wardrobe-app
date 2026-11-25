import { Link, Navigate, useLocation } from 'react-router';
import { FullScreenStatus } from '@/components/ui/FullScreenStatus';
import { useAuth } from './authContext';

/** Where Google sends the user back to. supabase-js exchanges the `?code=` on its own. */
export function AuthCallbackPage() {
  const auth = useAuth();
  const location = useLocation();

  // Cancelling on Google's screen (or a misconfigured redirect) comes back as ?error=…
  const params = new URLSearchParams(location.search || location.hash.slice(1));
  const providerError = params.get('error_description') ?? params.get('error');

  if (providerError) return <SignInFailed reason={providerError} />;
  if (auth.status === 'signed_in') return <Navigate to="/today" replace />;
  if (auth.status === 'signed_out') return <SignInFailed reason="The sign-in link expired." />;
  return <FullScreenStatus label="Signing you in…" />;
}

function SignInFailed({ reason }: { reason: string }) {
  return (
    <FullScreenStatus busy={false} label={`Sign-in didn't complete. ${reason}`}>
      <Link
        to="/sign-in"
        replace
        className="font-semibold text-brand-700 underline underline-offset-2"
      >
        Try again
      </Link>
    </FullScreenStatus>
  );
}
