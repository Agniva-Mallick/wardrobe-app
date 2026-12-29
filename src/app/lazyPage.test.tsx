// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';
import type * as LazyPageModule from './lazyPage';

// The global test setup replaces lazyPage with a preloading stand-in; this file tests the real one.
const { lazyPage } = await vi.importActual<typeof LazyPageModule>('./lazyPage');

afterEach(cleanup);

describe('lazyPage', () => {
  it('shows the fallback, then the named export once its chunk has loaded', async () => {
    const Page = lazyPage(
      () => Promise.resolve({ SettingsPage: () => <h1>Settings</h1> }),
      'SettingsPage',
    );
    render(
      <Suspense fallback={<p>Loading…</p>}>
        <Page />
      </Suspense>,
    );
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
  });

  it('a chunk that fails to download shows the error screen, not a blank page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Page = lazyPage(
      () => Promise.reject(new Error('Failed to fetch dynamically imported module')),
      'SettingsPage',
    );
    render(
      <ErrorBoundary fallback={<p role="alert">This page couldn&apos;t open</p>}>
        <Suspense fallback={<p>Loading…</p>}>
          <Page />
        </Suspense>
      </ErrorBoundary>,
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
