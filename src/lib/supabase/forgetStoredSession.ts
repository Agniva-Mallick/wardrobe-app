/**
 * Removes this browser's stored Supabase session without asking the server.
 *
 * Only for after delete_account(): the user no longer exists, but supabase-js keeps the session
 * if the sign-out request itself fails (offline), which would leave the app signed in to a
 * deleted account. The keys are supabase-js's default storage key, `sb-<project ref>-auth-token`
 * (plus `-code-verifier` from the PKCE flow).
 */
export function forgetStoredSession(): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('sb-') && key.includes('-auth-token')) localStorage.removeItem(key);
  }
}
