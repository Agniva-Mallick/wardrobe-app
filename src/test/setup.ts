import { createElement, type ComponentType } from 'react';
import { beforeAll, vi } from 'vitest';

/**
 * Route pages are lazy (src/app/lazyPage.ts), and `React.lazy` always suspends on its first
 * render, so every test would see the loading skeleton first. Here pages start loading as soon
 * as AppRoutes is imported, and `beforeAll` waits for them: tests render pages synchronously,
 * as before. `lazyPage.test.tsx` checks the real one.
 */
const loading = vi.hoisted(() => [] as Promise<unknown>[]);

vi.mock('@/app/lazyPage', () => ({
  lazyPage: (load: () => Promise<Record<string, ComponentType>>, name: string) => {
    let Page: ComponentType | undefined;
    const promise = load().then((module) => {
      Page = module[name];
    });
    loading.push(promise);
    return function PreloadedPage() {
      // Still loading: suspend the way React.lazy does (Suspense catches a thrown promise).
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      if (!Page) throw promise;
      return createElement(Page);
    };
  },
}));

beforeAll(async () => {
  await Promise.all(loading);
});

// jsdom doesn't scroll ("Not implemented: window.scrollTo"); pages scroll on navigation
// (ScrollToTop) and after "Save and add another". Tests that care replace this.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', {
    value: () => undefined,
    configurable: true,
    writable: true,
  });
}
