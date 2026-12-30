// Runs the spike page in headless Chrome (start `npm run serve` first) and prints a summary.
//   npm run spike -- tag marqo|clip [visionDtype=q8] [threads=4] [cpuThrottle=1]
//   npm run spike -- bg u2netp|modnet [threads=4] [cpuThrottle=1]
// CHROME=<path to chrome> if Chrome isn't at the Windows default location.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const [mode, which, ...rest] = process.argv.slice(2);
const MODELS = {
  marqo: { model: 'Marqo/marqo-fashionSigLIP', kind: 'siglip' },
  clip: { model: 'Xenova/clip-vit-base-patch32', kind: 'clip' },
};
const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  // Persistent profile: transformers.js keeps the downloaded models in Cache Storage.
  userDataDir: fileURLToPath(new URL('./chrome-profile', import.meta.url)),
  protocolTimeout: 30 * 60 * 1000,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
await page.goto('http://localhost:8099/');
await page.waitForFunction(() => window.spikeReady === true, { timeout: 60000 });

const [threads, throttle] =
  mode === 'tag'
    ? [Number(rest[1] ?? 4), Number(rest[2] ?? 1)]
    : [Number(rest[0] ?? 4), Number(rest[1] ?? 1)];
if (throttle > 1) {
  // Slows the page's main thread; with 1 thread onnxruntime runs there too.
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
}

let result;
if (mode === 'tag') {
  const options = { ...MODELS[which], dtype: rest[0] ?? 'q8', textDtype: 'q8', threads };
  result = await page.evaluate((o) => window.runTagging(o), options);
  for (const r of result.results)
    if (r.top3[0].id !== r.label)
      console.log(
        `  miss ${r.file.padEnd(18)} → ${r.top3.map((t) => `${t.id} ${t.score.toFixed(3)}`).join(', ')}`,
      );
} else {
  const fn = which === 'modnet' ? 'runModnet' : 'runU2netp';
  result = await page.evaluate((fn, o) => window[fn](o), fn, { threads });
}
console.log({ ...result.summary, cpuThrottle: throttle });
writeFileSync(
  new URL(`${mode}-${which}-${rest.join('-') || 'default'}.json`, out),
  JSON.stringify(result),
);
await browser.close();
