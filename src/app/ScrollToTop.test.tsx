// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router';
import { ScrollToTop } from './ScrollToTop';

let navigate: NavigateFunction = () => undefined;
function Navigator() {
  const next = useNavigate();
  useEffect(() => {
    navigate = next;
  }, [next]);
  return null;
}

const scrollTo = vi.fn();
beforeEach(() => {
  scrollTo.mockClear();
  Object.defineProperty(window, 'scrollTo', { value: scrollTo, configurable: true });
});
afterEach(cleanup);

describe('ScrollToTop', () => {
  it('scrolls to the top for a new path, but not for a new query or for Back', async () => {
    render(
      <MemoryRouter initialEntries={['/closet/a']}>
        <ScrollToTop />
        <Navigator />
      </MemoryRouter>,
    );
    expect(scrollTo).not.toHaveBeenCalled(); // first render: nothing to undo

    await act(() => navigate('/closet/a?with=office', { replace: true }));
    expect(scrollTo).not.toHaveBeenCalled(); // same page, an occasion chip

    await act(() => navigate('/closet/b'));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);

    await act(() => navigate(-1));
    expect(scrollTo).toHaveBeenCalledTimes(1); // Back: the browser restores the position
  });
});
