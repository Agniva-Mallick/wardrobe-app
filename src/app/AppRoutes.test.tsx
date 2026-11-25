// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from './AppRoutes';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

const heading = (name: string) => screen.getByRole('heading', { level: 1, name });
const tab = (name: string) => screen.getByRole('link', { name });

afterEach(cleanup);

describe('app shell', () => {
  it('opens the Today tab at /', () => {
    renderAt('/');
    expect(heading('Today')).toBeTruthy();
    expect(tab('Today').getAttribute('aria-current')).toBe('page');
  });

  it('switches tabs from the bottom navigation', async () => {
    const user = userEvent.setup();
    renderAt('/today');

    for (const name of ['Closet', 'Plan', 'Profile', 'Today']) {
      await user.click(tab(name));
      expect(heading(name)).toBeTruthy();
      expect(tab(name).getAttribute('aria-current')).toBe('page');
    }
  });

  it('shows a not-found page with the tab bar for unknown URLs', () => {
    renderAt('/does-not-exist');
    expect(heading('Page not found')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
  });
});
