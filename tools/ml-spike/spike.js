// Phase 2 spike, runs in the browser: zero-shot garment tagging and background removal on
// onnxruntime-web's WASM backend (CPU; what a phone without WebGPU uses). Results and
// decisions: docs/PLAN.md, "Phase 2 plan". Driven by the buttons, or by run.mjs (headless).
import {
  AutoProcessor,
  AutoTokenizer,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  env,
  pipeline,
  RawImage,
  SiglipTextModel,
  SiglipVisionModel,
} from '/node_modules/@huggingface/transformers/dist/transformers.web.js';
import { groups, slotOf } from '/labels.mjs';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

function normalizeRows(tensor) {
  const [rows, dims] = tensor.dims;
  const out = [];
  for (let r = 0; r < rows; r += 1) {
    const row = Array.from(tensor.data.slice(r * dims, (r + 1) * dims));
    const norm = Math.hypot(...row) || 1;
    out.push(row.map((v) => v / norm));
  }
  return out;
}

async function loadImage(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

const photoList = () => fetch('/photos.json').then((r) => r.json());

// Each model pinned to the commit the spike measured (as the app would): a changed file
// upstream can't silently change the results.
const REVISIONS = {
  'Marqo/marqo-fashionSigLIP': 'c56244cc94f92419e8369fa71efdaf403b124ce8',
  'Xenova/clip-vit-base-patch32': '6b7c523703ae26e39be4b03774966f8571c7f523',
  'Xenova/modnet': 'fa2fa546052fba4c08921230a26cc69a333fca12',
};
const U2NETP_URL =
  'https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/7112208dbac3a3642496c8d54e2f0f9bb3dc1dc8/onnx/model.onnx';

/**
 * Zero-shot tagging: one averaged embedding per label (3 prompt templates), cosine against
 * the image embedding. `dtype` is the vision model's precision, `textDtype` the text model's.
 */
export async function runTagging({ model, kind, dtype, textDtype = dtype, threads, photos }) {
  env.backends.onnx.wasm.numThreads = threads;
  photos ??= await photoList();
  const t0 = performance.now();
  const revision = REVISIONS[model];
  const tokenizer = await AutoTokenizer.from_pretrained(model, { revision });
  const TextModel = kind === 'siglip' ? SiglipTextModel : CLIPTextModelWithProjection;
  const VisionModel = kind === 'siglip' ? SiglipVisionModel : CLIPVisionModelWithProjection;
  const textModel = await TextModel.from_pretrained(model, {
    revision,
    dtype: textDtype,
    device: 'wasm',
  });
  const processor = await AutoProcessor.from_pretrained(model, { revision });
  const visionModel = await VisionModel.from_pretrained(model, { revision, dtype, device: 'wasm' });
  const loadMs = performance.now() - t0;

  // SigLIP was trained on open_clip's "canonicalize"d text: lowercase, no punctuation, and
  // padded to 64 tokens.
  const clean = (t) =>
    t
      .replace(/_/g, ' ')
      .replace(/[!-/:-@[-`{-~]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  async function embedTexts(texts) {
    const inputs =
      kind === 'siglip'
        ? tokenizer(texts.map(clean), { padding: 'max_length', max_length: 64, truncation: true })
        : tokenizer(texts, { padding: true, truncation: true });
    const out = await textModel(inputs);
    return normalizeRows(out.text_embeds ?? out.pooler_output);
  }

  const t1 = performance.now();
  const labels = [];
  for (const { id, prompts } of groups().type) {
    const rows = await embedTexts(prompts);
    const mean = rows[0].map((_, i) => rows.reduce((s, r) => s + r[i], 0) / rows.length);
    const norm = Math.hypot(...mean) || 1;
    labels.push({ id, vec: mean.map((v) => v / norm) });
  }
  const textMs = performance.now() - t1;

  const results = [];
  const times = [];
  for (const photo of photos) {
    const image = await RawImage.fromURL(`/photos/${photo.file}`);
    const s = performance.now();
    const out = await visionModel(await processor(image));
    times.push(performance.now() - s);
    const [vec] = normalizeRows(out.image_embeds ?? out.pooler_output);
    const top3 = labels
      .map(({ id, vec: lv }) => ({ id, score: dot(vec, lv) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    results.push({ file: photo.file, label: photo.label, top3 });
  }
  const n = results.length;
  const summary = {
    model,
    dtype,
    threads,
    crossOriginIsolated,
    n,
    top1: results.filter((r) => r.top3[0].id === r.label).length,
    top3: results.filter((r) => r.top3.some((t) => t.id === r.label)).length,
    slot: results.filter((r) => slotOf(r.top3[0].id) === slotOf(r.label)).length,
    loadMs: Math.round(loadMs),
    textMs: Math.round(textMs),
    // The first image includes warm-up; the median skips it.
    imageMsFirst: Math.round(times[0]),
    imageMsMedian: Math.round(median(times.slice(1))),
  };
  return { summary, results };
}

/** Checkerboard preview of the cut-out (small JPEG) + share of pixels kept. */
function cutoutPreview(img, maskCanvas) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const cut = document.createElement('canvas');
  cut.width = w;
  cut.height = h;
  const ctx = cut.getContext('2d');
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(maskCanvas, 0, 0, w, h);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const o = out.getContext('2d');
  for (let y = 0; y < h; y += 16)
    for (let x = 0; x < w; x += 16) {
      o.fillStyle = (x / 16 + y / 16) % 2 ? '#d6d6d6' : '#f4f4f4';
      o.fillRect(x, y, 16, 16);
    }
  o.drawImage(cut, 0, 0);
  const alpha = cut.getContext('2d').getImageData(0, 0, w, h).data;
  let kept = 0;
  for (let i = 3; i < alpha.length; i += 4) if (alpha[i] > 127) kept += 1;
  return { kept: kept / (w * h), jpg: out.toDataURL('image/jpeg', 0.8) };
}

/**
 * U²-Netp (4.4 MB, Apache-2.0) straight on onnxruntime-web: transformers.js has no "u2net"
 * model type. Pre/post-processing as rembg does it: stretch to 320×320, ImageNet mean/std,
 * min-max normalise the first (fused) output into an alpha mask.
 */
export async function runU2netp({ threads, photos }) {
  const ort = await import('/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';
  photos ??= await photoList();
  const t0 = performance.now();
  const res = await fetch(U2NETP_URL);
  const session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), {
    executionProviders: ['wasm'],
  });
  const loadMs = performance.now() - t0;
  const S = 320;
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const times = [];
  const cutouts = [];
  for (const photo of photos) {
    const img = await loadImage(`/photos/${photo.file}`);
    const s = performance.now();
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, S, S);
    const px = cx.getImageData(0, 0, S, S).data;
    const input = new Float32Array(3 * S * S);
    for (let i = 0; i < S * S; i += 1)
      for (let ch = 0; ch < 3; ch += 1)
        input[ch * S * S + i] = (px[i * 4 + ch] / 255 - mean[ch]) / std[ch];
    const out = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S]),
    });
    const pred = out[session.outputNames[0]].data;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of pred) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const mask = document.createElement('canvas');
    mask.width = S;
    mask.height = S;
    const mx = mask.getContext('2d');
    const md = mx.createImageData(S, S);
    for (let i = 0; i < S * S; i += 1)
      md.data[i * 4 + 3] = Math.round(((pred[i] - lo) / (hi - lo || 1)) * 255);
    mx.putImageData(md, 0, 0);
    times.push(performance.now() - s);
    cutouts.push({ file: photo.file, ...cutoutPreview(img, mask) });
  }
  const summary = {
    model: 'u2netp',
    threads,
    crossOriginIsolated,
    n: cutouts.length,
    loadMs: Math.round(loadMs),
    imageMsFirst: Math.round(times[0]),
    imageMsMedian: Math.round(median(times.slice(1))),
  };
  return { summary, cutouts };
}

/** MODNet (portrait matting) through transformers.js' background-removal pipeline. */
export async function runModnet({ threads, photos }) {
  env.backends.onnx.wasm.numThreads = threads;
  photos ??= await photoList();
  const t0 = performance.now();
  const segmenter = await pipeline('background-removal', 'Xenova/modnet', {
    revision: REVISIONS['Xenova/modnet'],
    dtype: 'fp32',
    device: 'wasm',
  });
  const loadMs = performance.now() - t0;
  const times = [];
  const cutouts = [];
  for (const photo of photos) {
    const image = await RawImage.fromURL(`/photos/${photo.file}`);
    const img = await loadImage(`/photos/${photo.file}`);
    const s = performance.now();
    const res = await segmenter(image);
    const out = Array.isArray(res) ? res[0] : res;
    times.push(performance.now() - s);
    // The pipeline returns the RGBA cut-out; its alpha works as the mask.
    cutouts.push({ file: photo.file, ...cutoutPreview(img, out.toCanvas()) });
  }
  const summary = {
    model: 'modnet',
    threads,
    crossOriginIsolated,
    n: cutouts.length,
    loadMs: Math.round(loadMs),
    imageMsFirst: Math.round(times[0]),
    imageMsMedian: Math.round(median(times.slice(1))),
  };
  return { summary, cutouts };
}

Object.assign(window, { runTagging, runU2netp, runModnet });

// Buttons, for running it on a phone (see README.md).
const log = (line) => (document.getElementById('log').textContent += `${line}\n`);
const threads = () => Number(document.getElementById('threads').value);
const buttons = {
  tag: () =>
    runTagging({
      model: 'Marqo/marqo-fashionSigLIP',
      kind: 'siglip',
      dtype: 'q8',
      threads: threads(),
    }),
  clip: () =>
    runTagging({
      model: 'Xenova/clip-vit-base-patch32',
      kind: 'clip',
      dtype: 'q8',
      threads: threads(),
    }),
  bg: () => runU2netp({ threads: threads() }),
};
for (const [id, run] of Object.entries(buttons)) {
  const button = document.getElementById(id);
  button.disabled = false;
  button.addEventListener('click', async () => {
    log(`${button.textContent}: running…`);
    try {
      const { summary } = await run();
      log(JSON.stringify(summary, null, 1));
    } catch (error) {
      log(`failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}
document.getElementById('env').textContent =
  `cross-origin isolated (threads): ${crossOriginIsolated} · cores: ${navigator.hardwareConcurrency} · ` +
  `WebGPU: ${'gpu' in navigator}`;
window.spikeReady = true;
