// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authStates, fakeProfile } from '@/test/fakes';
import { renderApp } from '@/test/renderApp';

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { signInWithOAuth: vi.fn(), signOut: vi.fn() }, from: vi.fn() },
}));

const heading = (name: string) => screen.getByRole('heading', { level: 1, name });
const tab = (name: string) => screen.getByRole('link', { name });

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('auth routing', () => {
  it('shows a loading screen while the saved session is restored', () => {
    renderApp('/today', { auth: authStates.loading });
    expect(screen.getByRole('status').textContent).toContain('Loading');
  });

  it('sends signed-out visitors to the sign-in page', () => {
    renderApp('/closet', { auth: authStates.signedOut });
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
  });

  it('offers the dev email sign-in in dev builds only', () => {
    renderApp('/sign-in', { auth: authStates.signedOut });
    expect(screen.getByRole('heading', { name: 'Dev sign-in' })).toBeTruthy();
    cleanup();

    vi.stubEnv('DEV', false);
    renderApp('/sign-in', { auth: authStates.signedOut });
    expect(screen.queryByRole('heading', { name: 'Dev sign-in' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
  });

  it('sends new users to onboarding until their profile has a city', () => {
    renderApp('/today', {
      auth: authStates.signedIn(),
      profile: fakeProfile({ city: null, lat: null, lon: null }),
    });
    expect(heading('Welcome!')).toBeTruthy();
  });

  it('skips the sign-in page for signed-in users', () => {
    renderApp('/sign-in', { auth: authStates.signedIn(), profile: fakeProfile() });
    expect(heading('Today')).toBeTruthy();
  });

  it('skips onboarding once the profile is complete', () => {
    renderApp('/onboarding', { auth: authStates.signedIn(), profile: fakeProfile() });
    expect(heading('Today')).toBeTruthy();
  });

  it('explains a cancelled Google sign-in on the callback page', () => {
    renderApp('/auth/callback?error=access_denied&error_description=User+cancelled', {
      auth: authStates.signedOut,
    });
    expect(screen.getByRole('status').textContent).toContain('User cancelled');
    expect(screen.getByRole('link', { name: 'Try again' })).toBeTruthy();
  });
});

describe('app shell (signed in, onboarded)', () => {
  const signedIn = () => ({ auth: authStates.signedIn(), profile: fakeProfile() });

  it('opens the Today tab at /', () => {
    renderApp('/', signedIn());
    expect(heading('Today')).toBeTruthy();
    expect(tab('Today').getAttribute('aria-current')).toBe('page');
  });

  it('switches tabs from the bottom navigation', async () => {
    const user = userEvent.setup();
    renderApp('/today', signedIn());

    for (const name of ['Closet', 'Plan', 'Profile', 'Today']) {
      await user.click(tab(name));
      expect(heading(name)).toBeTruthy();
      expect(tab(name).getAttribute('aria-current')).toBe('page');
    }
  });

  it('shows the profile with a sign-out button', () => {
    renderApp('/profile', signedIn());
    expect(screen.getByText('Kolkata, West Bengal')).toBeTruthy();
    expect(screen.getByText('asha@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('shows a not-found page with the tab bar for unknown URLs', () => {
    renderApp('/does-not-exist', signedIn());
    expect(heading('Page not found')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
  });
});
