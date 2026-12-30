import { useEffect, useRef } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/**
 * Opens each new page at the top. `<BrowserRouter>` leaves the window's scroll position alone,
 * so following a piece from low down in "Wear it with" opened the next item page halfway down.
 * Only a new path counts (picking an occasion chip changes `?with=` and must not jump), and
 * Back/Forward (POP) is left to the browser, which returns to where you were.
 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (navigationType !== NavigationType.Pop) window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  return null;
}
