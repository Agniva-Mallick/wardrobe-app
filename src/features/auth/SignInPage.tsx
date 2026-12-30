import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { brand } from '@/app/brand';
import { Button } from '@/components/ui/Button';
import { supabase } from '@/lib/supabase/client';
import { clearAccountDeletedNotice, hasAccountDeletedNotice } from './accountDeletedNotice';
import { useAuth } from './authContext';
import { DevSignInForm } from './DevSignInForm';
import { GoogleLogo } from './GoogleLogo';

export function SignInPage() {
  const auth = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read once, then cleared, so a reload of the sign-in page doesn't repeat it.
  const [accountDeleted] = useState(hasAccountDeletedNotice);
  useEffect(() => {
    clearAccountDeletedNotice();
  }, []);

  if (auth.status === 'signed_in') return <Navigate to="/today" replace />;

  async function signInWithGoogle() {
    setPending(true);
    setError(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    // On success the browser is already leaving for Google, so we only get here on failure.
    if (oauthError) {
      setError(oauthError.message);
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      {accountDeleted ? (
        <p
          role="status"
          className="mb-8 rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-700"
        >
          Your account and everything in it has been deleted.
        </p>
      ) : null}
      <img src="/icon.svg" alt="" className="size-16 rounded-2xl" />
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{brand.name}</h1>
      <p className="mt-2 text-stone-600">
        Your closet on your phone, and outfit ideas for college, office, weddings and festivals from
        clothes you already own.
      </p>

      <Button
        variant="secondary"
        fullWidth
        loading={pending}
        className="mt-10"
        onClick={() => {
          void signInWithGoogle();
        }}
      >
        {pending ? null : <GoogleLogo />}
        Continue with Google
      </Button>

      {error ? (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <p className="mt-6 text-xs text-stone-500">
        We only use your name and email address from Google. Your photos stay private to you.{' '}
        <Link to="/privacy" className="underline underline-offset-2 hover:text-stone-700">
          Privacy
        </Link>
      </p>

      {/* Vite replaces import.meta.env.DEV with `false` in `npm run build`, so the bundler
          drops this branch and the DevSignInForm module with it. */}
      {import.meta.env.DEV ? <DevSignInForm /> : null}
    </main>
  );
}
