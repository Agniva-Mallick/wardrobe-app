// Downloads the 32 evaluation photos listed in photos.json (openly licensed, from Wikimedia
// Commons, 512 px thumbnails) into photos/. They are not committed: the licences need
// attribution, which photos.json keeps (title, licence, source page).
// Usage: npm run photos
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const UA = 'wardrobe-ml-spike/0.1 (local model evaluation)';
const photos = JSON.parse(readFileSync(new URL('./photos.json', import.meta.url), 'utf8'));
const dir = new URL('./photos/', import.meta.url);
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Wikimedia asks for one request at a time and backing off on 429/503.
async function politeFetch(url) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await sleep(1500 + attempt * 8000);
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status !== 429 && res.status !== 503) return res;
  }
  throw new Error(`rate limited: ${url}`);
}

for (const photo of photos) {
  if (existsSync(new URL(photo.file, dir))) continue;
  const api = new URL('https://commons.wikimedia.org/w/api.php');
  api.search = new URLSearchParams({
    action: 'query',
    format: 'json',
    titles: photo.title,
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '512',
  }).toString();
  const data = await (await politeFetch(api)).json();
  const info = Object.values(data.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info?.thumburl) {
    console.log(`skipped ${photo.file}: no thumbnail for ${photo.title}`);
    continue;
  }
  const img = await politeFetch(info.thumburl);
  writeFileSync(new URL(photo.file, dir), Buffer.from(await img.arrayBuffer()));
  console.log(`saved ${photo.file}`);
}
