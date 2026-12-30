import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { brand } from './src/app/brand.ts';
import { contentSecurityPolicy, withCspHeader } from './src/lib/csp.ts';

/**
 * Writes the Content-Security-Policy into dist/_headers, which Cloudflare Pages serves. It is
 * generated (not typed into public/_headers) because it names the Supabase project, and the
 * project comes from VITE_SUPABASE_URL: the local stack, CI's placeholder, or production.
 */
function cspHeaders(): Plugin {
  let headersFile = '';
  let supabaseUrl: string | undefined;
  return {
    name: 'wardrobe:csp-headers',
    apply: 'build',
    configResolved(config) {
      headersFile = resolve(config.root, config.build.outDir, '_headers');
      supabaseUrl = (config.env as Record<string, string | undefined>).VITE_SUPABASE_URL;
    },
    closeBundle() {
      if (!supabaseUrl)
        throw new Error('VITE_SUPABASE_URL is needed for the Content-Security-Policy');
      const policy = contentSecurityPolicy(supabaseUrl);
      const current = readFileSync(headersFile, 'utf8');
      // Already there when the hook runs a second time for the same output.
      if (current.includes(`Content-Security-Policy: ${policy}`)) return;
      writeFileSync(headersFile, withCspHeader(current, policy));
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cspHeaders(),
    VitePWA({
      // 'prompt' (not 'autoUpdate'): a new deploy must never reload the page on its own,
      // or someone halfway through tagging 30 items in bulk add would lose their place.
      // src/app/UpdatePrompt.tsx shows a "Reload" toast instead.
      registerType: 'prompt',
      // No `includeAssets`/manifest icons: the files in public/ are already matched by
      // globPatterns below (listing them again put 7 files in the precache manifest twice).
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: brand.name,
        short_name: brand.shortName,
        description: brand.description,
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: brand.themeColor,
        background_color: brand.backgroundColor,
        categories: ['lifestyle', 'shopping'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the app shell so it opens offline. Data (closet, weather) needs the network.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Closet photos (signed URLs to the private bucket). A photo's path never changes
            // its bytes (src/lib/photos/paths.ts), so cache-first is safe. The cache KEY drops
            // the ?token=… query: a re-signed URL for the same photo is then a cache hit, not
            // another download from the 5 GB/month egress allowance.
            urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/sign/closet/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'closet-photos', // = PHOTO_CACHE_NAME; cleared on sign-out
              expiration: { maxEntries: 500, maxAgeSeconds: 365 * 24 * 60 * 60 },
              // 200 only: never cache an error, or an opaque response (size unknown, may be one).
              cacheableResponse: { statuses: [200] },
              plugins: [
                {
                  // This function is copied into sw.js as SOURCE TEXT, so it may only use its
                  // arguments and browser globals: Vite renamed an imported `URL` to `URL$1`
                  // in the copy, which threw in the service worker and broke every photo.
                  // scripts/check-sw.mjs fails the build if a renamed name shows up again.
                  cacheKeyWillBeUsed: ({ request }) =>
                    Promise.resolve(request.url.split('?')[0] ?? request.url),
                },
              ],
            },
          },
        ],
      },
      // No service worker in `npm run dev` (stale-cache confusion). Test PWA behaviour
      // with `npm run build && npm run preview`.
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries in their own chunks: they change far less often than our code, so after an
        // app update the service worker re-downloads only the app chunks (same file hash =
        // already cached). Icons are left to automatic splitting (each page takes its own).
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
            { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js)[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/](?!lucide-react[\\/])/ },
          ],
        },
      },
    },
  },
  test: {
    // Engine/domain tests run in plain Node (fast). Component tests opt in to a DOM
    // with a `// @vitest-environment jsdom` comment at the top of the file.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Preloads lazy route pages so tests can render them synchronously (see the file).
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
    // Fixed values so tests never depend on (or talk to) a real Supabase project.
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    },
  },
});
