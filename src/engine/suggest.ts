import { SLOTS, type SlotId } from '@/domain/categories';
import { hashString, mulberry32 } from '@/domain/random';
import { ENGINE_CONFIG } from './config';
import {
  candidatesBySlot,
  isWarmUpperPiece,
  layerFits,
  piecesClash,
  RELAX_ORDER,
  type Candidate,
  type FilterContext,
} from './filters';
import { rulesFor, type TemplateId } from './occasionRules';
import { missingText, outfitReasons, relaxationNote } from './reasons';
import {
  heroItem,
  itemScore,
  outfitScore,
  sameOccasionIndex,
  type OutfitScore,
  type ScoreContext,
} from './score';
import type { RelaxStep, SuggestInput, SuggestResult, Suggestion } from './types';
import { weatherFlags } from './weather';

const CFG = ENGINE_CONFIG;

const TEMPLATE_SLOTS: Record<TemplateId, readonly SlotId[]> = {
  separates: ['top', 'bottom', 'footwear'],
  one_piece: ['one_piece', 'footwear'],
};

const slotOrder = new Map<SlotId, number>(SLOTS.map((slot, index) => [slot.id, index]));
const bySlotOrder = (a: Candidate, b: Candidate) =>
  (slotOrder.get(a.item.slot) ?? 0) - (slotOrder.get(b.item.slot) ?? 0);

/** Core pieces only (an outfit is "the same" with a different watch). Sorted, so order-free. */
export function outfitKey(core: readonly Candidate[]): string {
  return core
    .map((piece) => piece.item.id)
    .sort()
    .join('+');
}

interface Built {
  key: string;
  pieces: Candidate[];
  scored: OutfitScore;
  jitter: number;
  final: number;
}

function cartesian<T>(lists: readonly (readonly T[])[]): T[][] {
  return lists.reduce<T[][]>(
    (combos, list) => combos.flatMap((combo) => list.map((entry) => [...combo, entry])),
    [[]],
  );
}

/** The best `count` candidates by item score (ties broken by id, so results are stable). */
function topCandidates(list: readonly Candidate[], ctx: ScoreContext, count: number): Candidate[] {
  return list
    .map((candidate) => ({ candidate, score: itemScore(candidate, ctx) }))
    .sort((a, b) => b.score - a.score || a.candidate.item.id.localeCompare(b.candidate.item.id))
    .slice(0, count)
    .map(({ candidate }) => candidate);
}

/** Adds the option that raises the score most, if any raises it by at least `optionalMinGain`. */
function bestAddition(
  base: Candidate[],
  baseScore: OutfitScore,
  options: readonly Candidate[],
  ctx: ScoreContext,
  required: boolean,
): { pieces: Candidate[]; scored: OutfitScore } | null {
  let best: { pieces: Candidate[]; scored: OutfitScore } | null = null;
  for (const option of options) {
    const pieces = [...base, option];
    const scored = outfitScore(pieces, ctx);
    if (!best || scored.score > best.scored.score) best = { pieces, scored };
  }
  if (required) return best;
  if (best && best.scored.score >= baseScore.score + CFG.optionalMinGain) return best;
  return { pieces: base, scored: baseScore };
}

interface Engine {
  input: SuggestInput;
  filterCtx: FilterContext;
  scoreCtx: ScoreContext;
}

/** Every valid outfit under the given relaxations, scored (before Shuffle exclusions). */
function buildOutfits({ input, filterCtx, scoreCtx }: Engine, relaxed: ReadonlySet<RelaxStep>) {
  const K = CFG.candidatesPerSlot;
  const bySlot = candidatesBySlot(input.items, filterCtx, relaxed);
  const pool = (slot: SlotId) => topCandidates(bySlot.get(slot) ?? [], scoreCtx, K);
  const allLayers = bySlot.get('layer') ?? [];
  // No forecast: don't pile on a sweater just because its colour works.
  const optionalLayers = topCandidates(
    input.weather
      ? allLayers
      : allLayers.filter((c) => c.item.warmth <= CFG.noForecastMaxLayerWarmth),
    scoreCtx,
    K,
  );
  const warmLayers = topCandidates(
    allLayers.filter((c) => isWarmUpperPiece(c.item)),
    scoreCtx,
    K,
  );
  const accessories = pool('accessory');
  const needWarmth = (filterCtx.weather?.cold ?? false) && !relaxed.has('weather');

  const outfits: Built[] = [];
  for (const template of filterCtx.rules.templates) {
    const cores = cartesian(TEMPLATE_SLOTS[template].map(pool));
    for (const core of cores) {
      if (piecesClash(core.map((piece) => piece.item))) continue;
      const hero = heroItem(core.map((piece) => piece.item));
      const fits = (layer: Candidate) => layerFits(layer.item, hero);
      let current: { pieces: Candidate[]; scored: OutfitScore } | null = {
        pieces: core,
        scored: outfitScore(core, scoreCtx),
      };
      const warmEnough = core.some((piece) => isWarmUpperPiece(piece.item));
      if (needWarmth && !warmEnough) {
        current = bestAddition(core, current.scored, warmLayers.filter(fits), scoreCtx, true);
      } else {
        current = bestAddition(core, current.scored, optionalLayers.filter(fits), scoreCtx, false);
      }
      if (!current) continue; // cold, and no warm layer to add
      current = bestAddition(current.pieces, current.scored, accessories, scoreCtx, false);
      if (!current) continue;

      const key = outfitKey(core);
      const jitter = (mulberry32((input.seed + hashString(key)) >>> 0)() - 0.5) * CFG.jitter;
      outfits.push({
        key,
        pieces: [...current.pieces].sort(bySlotOrder),
        scored: current.scored,
        jitter,
        final: current.scored.score + jitter,
      });
    }
  }
  return outfits;
}

/**
 * Relax rules in the agreed order until some outfit exists, then re-tighten any earlier step
 * that turns out not to be needed, so a rule is never broken for nothing. Every step left in
 * the result is needed by every returned outfit (each note is true for each outfit).
 */
function relaxUntilFound(engine: Engine): { relaxed: RelaxStep[]; outfits: Built[] } {
  const cache = new Map<string, Built[]>();
  const build = (steps: readonly RelaxStep[]) => {
    const id = steps.join(',');
    let outfits = cache.get(id);
    if (!outfits) {
      outfits = buildOutfits(engine, new Set(steps));
      cache.set(id, outfits);
    }
    return outfits;
  };

  let relaxed: RelaxStep[] = [];
  let outfits = build(relaxed);
  for (let i = 0; outfits.length === 0 && i < RELAX_ORDER.length; i += 1) {
    relaxed = RELAX_ORDER.slice(0, i + 1);
    outfits = build(relaxed);
  }
  if (outfits.length === 0) return { relaxed, outfits };

  for (const step of relaxed.slice(0, -1)) {
    const tighter = relaxed.filter((s) => s !== step);
    const attempt = build(tighter);
    if (attempt.length > 0) {
      relaxed = tighter;
      outfits = attempt;
    }
  }
  return { relaxed, outfits };
}

function sharedPieces(a: Built, b: Built): number {
  const ids = new Set(a.pieces.filter((p) => p.item.slot !== 'accessory').map((p) => p.item.id));
  return b.pieces.filter((p) => p.item.slot !== 'accessory' && ids.has(p.item.id)).length;
}

const heroId = (outfit: Built) => heroItem(outfit.pieces.map((piece) => piece.item))?.id;

/**
 * Greedy: best first, then the best that shares at most `maxSharedPieces` with each pick and
 * (by default) has its own top or one-piece.
 */
function pickDiverse(outfits: readonly Built[], count: number): Built[] {
  const sorted = [...outfits].sort((a, b) => b.final - a.final || a.key.localeCompare(b.key));
  const picked: Built[] = [];
  for (const outfit of sorted) {
    if (picked.length === count) break;
    const diverse = picked.every(
      (other) =>
        sharedPieces(other, outfit) <= CFG.maxSharedPieces &&
        !(CFG.distinctMainPiece && heroId(other) === heroId(outfit)),
    );
    if (diverse) picked.push(outfit);
  }
  return picked;
}

function features(outfit: Built, relaxed: readonly RelaxStep[], input: SuggestInput) {
  const items = outfit.pieces.map((piece) => piece.item);
  const values: Record<string, number> = {
    score: outfit.scored.score,
    jitter: outfit.jitter,
    pieces: items.length,
    has_layer: Number(items.some((item) => item.slot === 'layer')),
    has_accessory: Number(items.some((item) => item.slot === 'accessory')),
    one_piece: Number(items.some((item) => item.slot === 'one_piece')),
    formality_mean: items.reduce((sum, item) => sum + item.formality, 0) / items.length,
    relaxed_pieces: outfit.pieces.filter((piece) => piece.breaks.length > 0).length,
  };
  for (const [name, value] of Object.entries(outfit.scored.components)) {
    values[`c_${name}`] = value;
  }
  for (const step of RELAX_ORDER) values[`relax_${step}`] = Number(relaxed.includes(step));
  if (input.weather) {
    values.max_c = input.weather.maxC;
    values.min_c = input.weather.minC;
    values.humidity = input.weather.humidity;
    values.rain_chance = input.weather.rainChance;
  }
  return values;
}

/** The outfit engine: up to 3 diverse outfits for an occasion, with reasons. Pure and seeded. */
export function suggestOutfits(input: SuggestInput): SuggestResult {
  const rules = rulesFor(input.occasion);
  const flags = input.weather ? weatherFlags(input.weather) : null;
  const engine: Engine = {
    input,
    filterCtx: { rules, date: input.date, weather: flags },
    scoreCtx: {
      occasion: input.occasion,
      rules,
      date: input.date,
      weather: flags,
      sameOccasionWears: sameOccasionIndex(input.history ?? [], input.occasion),
      feedback: input.feedback ?? {},
      reserved: new Set(input.reservedItemIds ?? []),
      cache: new Map(),
    },
  };
  const base = { engineVersion: CFG.version };

  const { relaxed, outfits } = relaxUntilFound(engine);
  if (outfits.length === 0) {
    const bySlot = candidatesBySlot(input.items, engine.filterCtx, new Set(RELAX_ORDER));
    const empty = rules.templates.map((template) =>
      TEMPLATE_SLOTS[template].filter((slot) => (bySlot.get(slot) ?? []).length === 0),
    );
    return {
      ...base,
      suggestions: [],
      relaxed: [],
      note: null,
      missing: missingText(empty, rules, input.items.length === 0),
    };
  }

  // Shuffle: never an outfit already shown, and preferably not the same top or one-piece.
  const excluded = new Set(input.excludeKeys ?? []);
  const shownHeroes = new Set(outfits.filter((outfit) => excluded.has(outfit.key)).map(heroId));
  const candidates = outfits
    .filter((outfit) => !excluded.has(outfit.key))
    .map((outfit) =>
      shownHeroes.has(heroId(outfit))
        ? { ...outfit, final: outfit.final * CFG.shownMainPieceFactor }
        : outfit,
    );
  const picked = pickDiverse(candidates, input.count ?? CFG.outfitsPerRequest);
  const suggestions: Suggestion[] = picked.map((outfit) => ({
    key: outfit.key,
    pieces: outfit.pieces.map(({ item }) => ({ slot: item.slot, item })),
    score: outfit.scored.score,
    components: outfit.scored.components,
    reasons: outfitReasons(outfit.pieces, outfit.scored, input.weather, engine.scoreCtx),
    features: features(outfit, relaxed, input),
  }));

  const top = picked[0];
  return {
    ...base,
    suggestions,
    relaxed,
    note: top
      ? relaxationNote(relaxed, {
          rules,
          weather: input.weather,
          ctx: engine.scoreCtx,
          pieces: top.pieces,
        })
      : null,
    missing: top ? null : `You've seen every outfit for ${rules.phrase} your clean clothes allow.`,
  };
}
