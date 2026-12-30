// Runs after `vite build` (see the "build" script). vite-plugin-pwa copies the runtime-caching
// functions from vite.config.ts into dist/sw.js as source text. If one of them uses a name the
// config imported, the config bundler renames it (`URL` became `URL$1`) and the copy throws
// inside the service worker: every closet photo failed once the worker took over. A renamed
// name looks like `name$1`, so any such token in sw.js fails the build.
import { readFileSync } from 'node:fs';

const sw = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8');
const renamed = [...new Set(sw.match(/\b[A-Za-z_][A-Za-z0-9_]*\$\d+\b/g) ?? [])];
if (renamed.length > 0) {
  console.error(
    `dist/sw.js uses ${renamed.join(', ')}: a name renamed by the config bundler, which doesn't ` +
      'exist in the service worker. Use only the function arguments and browser globals in ' +
      'the runtimeCaching functions of vite.config.ts.',
  );
  process.exit(1);
}
console.log('dist/sw.js: no renamed names in the runtime-caching code');
