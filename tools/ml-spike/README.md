# ML spike (Phase 2)

Measures on-device garment **tagging** (zero-shot clothing type) and **background removal**
in a browser, with the models running on onnxruntime-web's WASM backend (CPU), as a phone
without WebGPU would run them. Results and the decision are in
[docs/PLAN.md → Phase 2 plan](../../docs/PLAN.md#phase-2-plan-draft-2026-12-31).

Not part of the app: it has its own `package.json`, isn't built or deployed, and ESLint skips
it (plain browser/Node JS).

## On the laptop

```bash
cd tools/ml-spike
npm install
npm run photos                       # 32 openly licensed photos from Wikimedia Commons → photos/
npm run serve                        # http://localhost:8099/ (leave it running)

# in a second terminal (same folder):
npm run spike -- tag marqo           # Marqo-FashionSigLIP, int8 vision model, 4 threads
npm run spike -- tag marqo q4        # its 4-bit vision model
npm run spike -- tag clip            # OpenAI CLIP ViT-B/32, int8
npm run spike -- tag marqo q8 1 4    # 1 thread, CPU throttled 4× (a rough phone stand-in)
npm run spike -- bg u2netp           # background removal, U²-Netp
npm run spike -- bg modnet           # background removal, MODNet
node sheet.mjs                       # out/cutouts-*.png: photo | U²-Netp | MODNet
```

The first run of each model downloads it from Hugging Face (Marqo ≈ 200 MB including the
text model, CLIP ≈ 150 MB, U²-Netp 4 MB); `chrome-profile/` keeps them for later runs. Every
model is pinned to the commit that was measured (`REVISIONS` in `spike.js`). Set `CHROME=` to
Chrome's path if it isn't at the Windows default location.

## On an Android phone (the measurement Phase 2 still needs)

1. Phone: Settings → About phone → tap **Build number** 7 times → Developer options →
   **USB debugging** on. Connect it to the laptop with a USB cable.
2. Laptop: open `chrome://inspect/#devices` in Chrome → **Port forwarding…** → add port
   `8099` → `localhost:8099` → tick **Enable port forwarding** → Done.
3. Laptop: `npm run serve`. Phone (Chrome, on Wi-Fi): open `http://localhost:8099/`. Through
   the forwarded port the page counts as `localhost`, so it is a secure, cross-origin
   isolated page and WASM threads work.
4. Tap the buttons with Threads = 1, then 4. Each prints a JSON summary (`imageMsMedian` is
   the number that matters). Note the phone model with the numbers.

## Files

| File               | What it does                                                               |
| ------------------ | -------------------------------------------------------------------------- |
| `photos.json`      | the 32 evaluation photos: label, Commons title, licence, source page       |
| `labels.mjs`       | a prompt for each of the app's 50 clothing types (3 templates each)        |
| `spike.html/js`    | the page: tagging (transformers.js), U²-Netp (raw onnxruntime-web), MODNet |
| `serve.mjs`        | static server with COOP/COEP headers (needed for WASM threads)             |
| `run.mjs`          | headless Chrome runner: prints accuracy and timings, saves JSON in `out/`  |
| `sheet.mjs`        | renders the cut-outs side by side                                          |
| `fetch-photos.mjs` | downloads the photos (slowly, as Wikimedia asks)                           |

The photos are mostly people wearing the clothes, unlike closet photos laid on a bed, and
32 photos give a rough ranking only. Re-measure on the owner's own clothes before tuning
anything.
