import type { SlotId } from '@/domain/categories';
import { hexToRgb, rgbToLab, deltaE2000 } from '@/domain/colorScience';
import { getColor } from '@/domain/colors';
import { PATTERNS } from '@/domain/itemAttributes';
import { ENGINE_CONFIG } from './config';

const C = ENGINE_CONFIG.colour;

export type HarmonyKind =
  'neutral' | 'accent' | 'tonal' | 'analogous' | 'complementary' | 'triadic' | 'clash' | 'busy';

export interface HarmonyResult {
  score: number;
  kind: HarmonyKind;
  /** Distinct accent colour ids, in outfit order. */
  accents: string[];
  /** Distinct neutral colour ids, in outfit order. */
  neutrals: string[];
  boldPatterns: number;
}

export interface HarmonyPiece {
  slot: SlotId;
  colors: readonly string[];
  pattern: string | null;
}

const boldPatterns = new Set<string>(PATTERNS.filter((p) => p.bold).map((p) => p.id));

/** Goes with anything. Brown counts only for shoes and accessories (brown shoes, belt). */
export function isNeutralFor(slot: SlotId, colorId: string): boolean {
  const def = getColor(colorId);
  if (!def) return true; // unknown id: ignore it rather than call it a clash
  if (def.neutral || C.extraNeutrals.includes(colorId)) return true;
  return (slot === 'footwear' || slot === 'accessory') && C.footwearNeutrals.includes(colorId);
}

function wheelDistance(a: string, b: string): number | null {
  const ha = C.wheel[a];
  const hb = C.wheel[b];
  if (ha === undefined || hb === undefined) return null;
  const diff = Math.abs(ha - hb) % 360;
  return Math.min(diff, 360 - diff);
}

const labCache = new Map<string, ReturnType<typeof rgbToLab>>();
function labOf(colorId: string) {
  let lab = labCache.get(colorId);
  if (!lab) {
    const def = getColor(colorId);
    if (!def) return null;
    lab = rgbToLab(hexToRgb(def.hex));
    labCache.set(colorId, lab);
  }
  return lab;
}

/** How well two accent colours go together. */
export function pairHarmony(a: string, b: string): { score: number; kind: HarmonyKind } {
  const labA = labOf(a);
  const labB = labOf(b);
  if (a === b || (labA && labB && deltaE2000(labA, labB) < C.tonalDeltaE)) {
    return { score: C.tonal, kind: 'tonal' };
  }
  const distance = wheelDistance(a, b);
  if (distance === null) return { score: C.clash, kind: 'clash' };
  if (distance <= C.analogousDegrees) return { score: C.analogous, kind: 'analogous' };
  if (Math.abs(distance - 180) <= C.complementaryTolerance) {
    return { score: C.complementary, kind: 'complementary' };
  }
  if (Math.abs(distance - 120) <= C.triadicTolerance) return { score: C.triadic, kind: 'triadic' };
  return { score: C.clash, kind: 'clash' };
}

/**
 * Colour harmony of a whole outfit, from each piece's main colour: neutrals go with anything,
 * one accent colour is ideal, two accents must suit each other on the colour wheel, three is
 * busy, and two bold patterns (checks + florals) are heavily penalised.
 */
export function colourHarmony(pieces: readonly HarmonyPiece[]): HarmonyResult {
  const accents: string[] = [];
  const neutrals: string[] = [];
  let accentPieces = 0;
  for (const piece of pieces) {
    const main = piece.colors[0];
    if (main === undefined) continue;
    if (isNeutralFor(piece.slot, main)) {
      if (!neutrals.includes(main)) neutrals.push(main);
    } else {
      accentPieces += 1;
      if (!accents.includes(main)) accents.push(main);
    }
  }
  const bold = pieces.filter(
    (piece) =>
      piece.slot !== 'accessory' && piece.pattern !== null && boldPatterns.has(piece.pattern),
  ).length;

  let result: { score: number; kind: HarmonyKind };
  const [first, second] = accents;
  if (first === undefined) result = { score: C.allNeutral, kind: 'neutral' };
  else if (accentPieces === 1) result = { score: C.oneAccent, kind: 'accent' };
  else if (second === undefined) result = { score: C.tonal, kind: 'tonal' };
  else if (accents.length === 2) result = pairHarmony(first, second);
  else {
    let weakest = 1;
    for (let i = 0; i < accents.length; i += 1) {
      for (let j = i + 1; j < accents.length; j += 1) {
        const a = accents[i];
        const b = accents[j];
        if (a !== undefined && b !== undefined)
          weakest = Math.min(weakest, pairHarmony(a, b).score);
      }
    }
    result = { score: weakest * C.busyFactor, kind: 'busy' };
  }

  const score = bold >= 2 ? result.score * C.twoBoldPatternsFactor : result.score;
  return { score, kind: result.kind, accents, neutrals, boldPatterns: bold };
}
