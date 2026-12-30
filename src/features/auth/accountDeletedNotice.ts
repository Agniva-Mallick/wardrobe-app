/**
 * "Your account was deleted" on the sign-in page. Signing out after the delete sends the app to
 * /sign-in through the route guard, which can't carry navigation state, so the notice travels
 * in sessionStorage (this tab only, gone when it closes).
 */
const KEY = 'wardrobe:account-deleted';

export function rememberAccountDeleted(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage can be unavailable (private mode quirks); the notice is a nicety.
  }
}

export function hasAccountDeletedNotice(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function clearAccountDeletedNotice(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // See rememberAccountDeleted().
  }
}
