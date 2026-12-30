// Side-by-side sheet of the cut-outs (photo | U²-Netp | MODNet), to judge quality by eye.
// Needs `npm run serve` and both background runs with default arguments.
// Usage: node sheet.mjs → out/cutouts-1.png, out/cutouts-2.png
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const read = (name) =>
  JSON.parse(readFileSync(new URL(`./out/${name}`, import.meta.url), 'utf8')).cutouts;
const u2 = read('bg-u2netp-default.json');
const mod = read('bg-modnet-default.json');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 6 * 134, height: 400 });
// Same origin as the photos (the server's CORP header blocks other origins).
await page.goto('http://localhost:8099/');
for (let part = 0; part * 16 < u2.length; part += 1) {
  const cells = u2.slice(part * 16, part * 16 + 16).map((c, i) => {
    const m = mod[part * 16 + i];
    return `<figure><img src="/photos/${c.file}"><figcaption>${c.file}</figcaption></figure>
<figure><img src="${c.jpg}"><figcaption>U²-Netp ${c.kept.toFixed(2)}</figcaption></figure>
<figure><img src="${m.jpg}"><figcaption>MODNet ${m.kept.toFixed(2)}</figcaption></figure>`;
  });
  await page.setContent(
    `<style>body{margin:0;font:10px sans-serif;display:grid;grid-template-columns:repeat(6,130px);gap:4px}
figure{margin:0}img{width:130px;height:130px;object-fit:contain;background:#fff}</style>${cells.join('')}`,
    { waitUntil: 'load', timeout: 120000 },
  );
  const path = new URL(`./out/cutouts-${part + 1}.png`, import.meta.url);
  await page.screenshot({ path: path.pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: true });
}
await browser.close();
console.log('wrote out/cutouts-*.png');
