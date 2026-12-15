import { deltaE2000, rgbToHex, rgbToLab, type Lab } from '@/domain/colorScience';
import { nearestColor, type ColorId } from '@/domain/colors';

/**
 * Best-effort "what colours is this garment?" from a small RGBA image (PLAN.md change 6).
 * Pure function: no DOM, so it runs in Vitest and, in slice 4, in a Web Worker.
 *
 * 1. Background: cluster the border pixels; big border clusters that are NOT also common in the
 *    centre are background (a wall or bedsheet), so a garment touching the edges isn't erased.
 * 2. Foreground: every pixel that doesn't look like (CIEDE2000) a background colour, weighted
 *    towards the centre, where the garment usually is.
 * 3. Weighted k-means in CIELAB, then each cluster is named with the nearest palette colour.
 * Until background removal arrives (Phase 2) this will sometimes be wrong; the chips are
 * one-tap editable in the form.
 */

export interface DetectedColor {
  id: ColorId;
  /** The measured colour (mean of the cluster), stored in items.color_hex. */
  hex: string;
  /** Fraction of the (weighted) garment area, 0–1. */
  share: number;
}

export const DETECT_CONFIG = {
  /** Outer ring used to estimate the background, as a fraction of each side. */
  borderFraction: 0.08,
  /** A border colour must cover this much of the border to count as background… */
  backgroundMinBorderShare: 0.25,
  /** …and be at most this common in the centre box relative to the border. */
  backgroundMaxCenterRatio: 0.5,
  /** Pixels closer than this (CIEDE2000) to a background colour are dropped. */
  backgroundDeltaE: 12,
  /** Gaussian centre weighting, in fractions of the image size. */
  centerSigma: 0.35,
  /** If less foreground than this is left, the garment probably matches the background:
   *  fall back to the centre of the photo without removing anything. */
  minForegroundShare: 0.08,
  clusters: 4,
  iterations: 12,
  /** Report a colour only if it covers this much of the garment. */
  minShare: 0.12,
  maxColors: 3,
  seed: 20261125,
} as const;

interface Point {
  lab: Lab;
  r: number;
  g: number;
  b: number;
  x: number;
  y: number;
  weight: number;
}

interface Cluster {
  lab: Lab;
  weight: number;
  r: number;
  g: number;
  b: number;
}

/** Small deterministic PRNG so the same photo always gives the same colours (and tests pass). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist2 = (p: Lab, q: Lab) => (p.L - q.L) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2;

function pickWeighted(points: readonly Point[], scores: readonly number[], random: () => number) {
  const total = scores.reduce((sum, score) => sum + score, 0);
  if (total <= 0) return undefined;
  let target = random() * total;
  for (let i = 0; i < points.length; i++) {
    target -= scores[i] ?? 0;
    if (target <= 0) return points[i];
  }
  return points.at(-1);
}

/**
 * Weighted k-means (k-means++ start) in CIELAB. Plain Euclidean Lab distance here: k-means
 * needs means, which CIEDE2000 doesn't define.
 */
function kmeans(points: readonly Point[], k: number, random: () => number): Cluster[] {
  if (points.length === 0) return [];
  const centroids: Lab[] = [];
  const first = pickWeighted(
    points,
    points.map((point) => point.weight),
    random,
  );
  if (!first) return [];
  centroids.push(first.lab);
  while (centroids.length < k) {
    const scores = points.map(
      (point) => point.weight * Math.min(...centroids.map((c) => dist2(point.lab, c))),
    );
    const next = pickWeighted(points, scores, random);
    if (!next) break; // every point already sits on a centroid
    centroids.push(next.lab);
  }

  let assignment = new Int32Array(points.length).fill(-1);
  for (let iteration = 0; iteration < DETECT_CONFIG.iterations; iteration++) {
    const next = new Int32Array(points.length);
    points.forEach((point, i) => {
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      centroids.forEach((centroid, c) => {
        const d = dist2(point.lab, centroid);
        if (d < bestDistance) {
          bestDistance = d;
          best = c;
        }
      });
      next[i] = best;
    });
    const changed = next.some((value, i) => value !== assignment[i]);
    assignment = next;
    for (let c = 0; c < centroids.length; c++) {
      let weight = 0;
      let L = 0;
      let a = 0;
      let b = 0;
      points.forEach((point, i) => {
        if (assignment[i] !== c) return;
        weight += point.weight;
        L += point.lab.L * point.weight;
        a += point.lab.a * point.weight;
        b += point.lab.b * point.weight;
      });
      if (weight > 0) centroids[c] = { L: L / weight, a: a / weight, b: b / weight };
    }
    if (!changed) break;
  }

  return centroids
    .map((lab, c) => {
      let weight = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      points.forEach((point, i) => {
        if (assignment[i] !== c) return;
        weight += point.weight;
        r += point.r * point.weight;
        g += point.g * point.weight;
        b += point.b * point.weight;
      });
      return weight > 0 ? { lab, weight, r: r / weight, g: g / weight, b: b / weight } : null;
    })
    .filter((cluster): cluster is Cluster => cluster !== null)
    .sort((x, y) => y.weight - x.weight);
}

export function detectColors(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): DetectedColor[] {
  const cfg = DETECT_CONFIG;
  const random = mulberry32(cfg.seed);
  const bx = Math.max(1, Math.round(width * cfg.borderFraction));
  const by = Math.max(1, Math.round(height * cfg.borderFraction));
  const isBorder = (x: number, y: number) =>
    x < bx || y < by || x >= width - bx || y >= height - by;
  const isCenter = (x: number, y: number) =>
    x >= width * 0.3 && x < width * 0.7 && y >= height * 0.3 && y < height * 0.7;

  const points: Point[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if ((rgba[i + 3] ?? 255) < 128) continue; // transparent: not part of the garment
      const r = rgba[i] ?? 0;
      const g = rgba[i + 1] ?? 0;
      const b = rgba[i + 2] ?? 0;
      const dx = (x + 0.5) / width - 0.5;
      const dy = (y + 0.5) / height - 0.5;
      const weight = Math.exp(-(dx * dx + dy * dy) / (2 * cfg.centerSigma ** 2));
      points.push({ lab: rgbToLab({ r, g, b }), r, g, b, x, y, weight });
    }
  }
  if (points.length === 0) return [];

  // 1. Background colours from the border.
  const border = points.filter((p) => isBorder(p.x, p.y)).map((p) => ({ ...p, weight: 1 }));
  const center = points.filter((p) => isCenter(p.x, p.y));
  const shareNear = (list: readonly Point[], lab: Lab) =>
    list.length === 0
      ? 0
      : list.filter((p) => deltaE2000(p.lab, lab) < cfg.backgroundDeltaE).length / list.length;
  const backgrounds = kmeans(border, 3, random)
    .filter((cluster) => cluster.weight / border.length >= cfg.backgroundMinBorderShare)
    .map((cluster) => cluster.lab)
    .filter(
      (lab) => shareNear(center, lab) <= cfg.backgroundMaxCenterRatio * shareNear(border, lab),
    );

  // 2. Foreground pixels.
  const totalWeight = points.reduce((sum, p) => sum + p.weight, 0);
  let foreground = points.filter((p) =>
    backgrounds.every((bg) => deltaE2000(p.lab, bg) >= cfg.backgroundDeltaE),
  );
  const foregroundWeight = foreground.reduce((sum, p) => sum + p.weight, 0);
  if (foregroundWeight < cfg.minForegroundShare * totalWeight) foreground = center;
  if (foreground.length === 0) foreground = points;

  // 3. Cluster, name and merge.
  const clusters = kmeans(foreground, cfg.clusters, random);
  const clusterTotal = clusters.reduce((sum, cluster) => sum + cluster.weight, 0);
  const named = new Map<ColorId, DetectedColor>();
  for (const cluster of clusters) {
    const id = nearestColor(cluster.lab);
    const share = cluster.weight / clusterTotal;
    const existing = named.get(id);
    if (existing) existing.share += share;
    else named.set(id, { id, hex: rgbToHex(cluster), share }); // clusters are sorted: biggest first
  }

  const ranked = [...named.values()].sort((x, y) => y.share - x.share);
  const kept = ranked.filter((color) => color.share >= cfg.minShare).slice(0, cfg.maxColors);
  return (kept.length > 0 ? kept : ranked.slice(0, 1)).map((color) => ({
    ...color,
    share: Math.round(color.share * 1000) / 1000,
  }));
}
