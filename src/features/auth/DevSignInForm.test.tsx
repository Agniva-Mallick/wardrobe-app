// @vitest-environment jsdom
import { AuthError } from '@supabase/supabase-js';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DevSignInForm } from './DevSignInForm';

// vi.mock is hoisted above the imports, so the mock fn must be created with vi.hoisted too.
const { signInWithOtp } = vi.hoisted(() => ({ signInWithOtp: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { signInWithOtp } } }));

afterEach(cleanup);

async function submit(email: string) {
  const user = userEvent.setup();
  render(<DevSignInForm />);
  await user.type(screen.getByRole('textbox', { name: 'Email' }), email);
  await user.click(screen.getByRole('button', { name: 'Send magic link' }));
}

describe('DevSignInForm', () => {
  it('sends a magic link that returns to the OAuth callback page', async () => {
    signInWithOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });

    await submit('  asha@test.local ');

    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'asha@test.local',
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('asha@test.local');
    expect(screen.getByRole('link', { name: 'local mail catcher' }).getAttribute('href')).toBe(
      'http://127.0.0.1:54324',
    );
  });

  it('shows the error when the local stack refuses', async () => {
    signInWithOtp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthError('Email logins are disabled', 422),
    });

    await submit('asha@test.local');

    expect((await screen.findByRole('alert')).textContent).toBe('Email logins are disabled');
  });

  it('does nothing until an email is typed', () => {
    render(<DevSignInForm />);
    expect(screen.getByRole('button', { name: 'Send magic link' }).hasAttribute('disabled')).toBe(
      true,
    );
  });
});
