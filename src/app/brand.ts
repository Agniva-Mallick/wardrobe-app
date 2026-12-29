/**
 * Single source of truth for the app's name and colours (used by the PWA manifest,
 * icon generation and the UI).
 *
 * Renaming the app also needs: the <title> in index.html, and the app name on the
 * Google OAuth consent screen (Google Cloud console).
 */
export const brand = {
  name: 'Wardrobe',
  shortName: 'Wardrobe',
  description:
    'Digitise your closet and get outfit ideas for college, office, weddings and festivals.',
  /** Tailwind teal-700, same as the `brand-700` token in src/styles/index.css. */
  themeColor: '#0f766e',
  /** Tailwind stone-50, the app background. */
  backgroundColor: '#fafaf9',
  /**
   * Where users can ask for their account to be deleted (shown on the privacy page). Set this
   * before the first public release; a real address, not a personal one you'd mind publishing.
   */
  contactEmail: null as string | null,
} as const;
