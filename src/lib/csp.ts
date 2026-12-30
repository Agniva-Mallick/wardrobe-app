/**
 * The Content-Security-Policy of the deployed app. vite.config.ts builds it from the Supabase
 * URL at build time and writes it into dist/_headers (Cloudflare Pages). Pure, so it's tested.
 *
 * Everything the app loads is listed: its own files, the Supabase API + photos, and the
 * three Open-Meteo APIs. Anything injected from elsewhere (a script, a frame, a beacon) is
 * refused by the browser.
 */

/** Hosts behind `WeatherProvider` (src/lib/weather). A new provider must be added here. */
export const WEATHER_ORIGINS = [
  'https://api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://archive-api.open-meteo.com',
] as const;

export function contentSecurityPolicy(supabaseUrl: string): string {
  const supabase = new URL(supabaseUrl).origin;
  // supabase-js opens its realtime socket on the same host (unused today, cheap to allow).
  const realtime = supabase.replace(/^http/, 'ws');
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'"]],
    // React `style` attributes (colour tiles, progress bars) are inline styles.
    ['style-src', ["'self'", "'unsafe-inline'"]],
    // data:/blob: = photo previews made on the phone before upload.
    ['img-src', ["'self'", 'data:', 'blob:', supabase]],
    ['connect-src', ["'self'", supabase, realtime, ...WEATHER_ORIGINS]],
    ['font-src', ["'self'"]],
    // The service worker and the photo Web Workers are files on our own origin.
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    // Nobody may put the app in a frame (clickjacking); X-Frame-Options says the same.
    ['frame-ancestors', ["'none'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(' ')}`).join('; ');
}

/**
 * Adds the policy to the `/*` block of a Cloudflare `_headers` file (the file in public/ keeps
 * its comments and other rules). Throws if there is no `/*` block or a policy is already set.
 */
export function withCspHeader(headersFile: string, policy: string): string {
  if (/^\s*Content-Security-Policy:/im.test(headersFile))
    throw new Error('_headers already sets a Content-Security-Policy');
  const lines = headersFile.split('\n');
  const block = lines.findIndex((line) => line.trim() === '/*');
  if (block === -1) throw new Error('_headers has no "/*" block for the policy');
  lines.splice(block + 1, 0, `  Content-Security-Policy: ${policy}`);
  return lines.join('\n');
}
