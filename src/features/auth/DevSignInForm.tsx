import { useId, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { supabase } from '@/lib/supabase/client';

/** The local stack's mail catcher (supabase/config.jsonc → local_smtp.port). */
const LOCAL_MAIL_URL = 'http://127.0.0.1:54324';

type SendState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent'; email: string }
  | { status: 'error'; message: string };

/**
 * DEV ONLY: magic-link sign-in against the LOCAL Supabase stack, for testing without Google and
 * for signing in as a second test user. SignInPage renders it only when `import.meta.env.DEV`,
 * so production builds drop this module entirely (checked by searching dist/). Production also
 * has the email provider switched off, so the form couldn't work there anyway.
 */
export function DevSignInForm() {
  const ids = useId();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<SendState>({ status: 'idle' });

  async function sendLink(address: string) {
    setState({ status: 'sending' });
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      // Same callback as Google: with PKCE the link brings back a ?code= that supabase-js
      // exchanges, so open the email in this same browser (the verifier lives here).
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setState(
      error ? { status: 'error', message: error.message } : { status: 'sent', email: address },
    );
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (address === '') return;
    void sendLink(address);
  }

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white p-4"
    >
      <h2 id={`${ids}-title`} className="font-semibold text-stone-900">
        Dev sign-in
      </h2>
      <p className="mt-1.5 text-sm text-stone-600">
        Local stack only. This form isn&apos;t in production builds.
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        <label htmlFor={`${ids}-email`} className="sr-only">
          Email
        </label>
        <input
          id={`${ids}-email`}
          type="email"
          autoComplete="email"
          placeholder="you@test.local"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
        />
        <Button
          type="submit"
          variant="secondary"
          fullWidth
          loading={state.status === 'sending'}
          disabled={email.trim() === ''}
        >
          Send magic link
        </Button>
      </form>

      {state.status === 'sent' ? (
        <p role="status" className="mt-4 text-sm text-stone-600">
          Link sent to {state.email}. Open the{' '}
          <a
            href={LOCAL_MAIL_URL}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline underline-offset-2"
          >
            local mail catcher
          </a>{' '}
          in this browser and click the link in the email.
        </p>
      ) : null}
      {state.status === 'error' ? (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
