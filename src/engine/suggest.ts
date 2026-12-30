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

/** The anchor item among the allowed candidates, if it is allowed under these relaxations. */
function findAnchor(
  bySlot: ReadonlyMap<SlotId, readonly Candidate[]>,
  anchorId: string | undefined,
): Candidate | undefined {
  if (anchorId === undefined) return undefined;
  for (const list of bySlot.values()) {
    const found = list.find((candidate) => candidate.item.id === anchorId);
    if (found) return found;
  }
  return undefined;
}

const isCoreSlot = (slot: SlotId) => slot !== 'layer' && slot !== 'accessory';

/** With a top or a saree as the anchor, only the templates that have a place for it. */
function templatesFor(
  templates: readonly TemplateId[],
  anchorSlot: SlotId | undefined,
): readonly TemplateId[] {
  if (anchorSlot === undefined || !isCoreSlot(anchorSlot)) return templates;
  return templates.filter((template) => TEMPLATE_SLOTS[template].includes(anchorSlot));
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
  const anchor = findAnchor(bySlot, input.anchorItemId);
  // The anchor needs more relaxing (or is never right for this occasion).
  if (input.anchorItemId !== undefined && !anchor) return [];
  const anchorSlot = anchor?.item.slot;
  const pool = (slot: SlotId) =>
    anchor && slot === anchorSlot ? [anchor] : topCandidates(bySlot.get(slot) ?? [], scoreCtx, K);
  const allLayers = bySlot.get('layer') ?? [];
  // No forecast: don't pile on a sweater just because its colour works. With an anchor, no
  // optional layer at all: "what goes with this shirt" is answered by bottoms and shoes, and
  // the same hoodie on every idea is noise (a needed warm layer is still added).
  const optionalLayers = anchor
    ? []
    : topCandidates(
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
  for (const template of templatesFor(filterCtx.rules.templates, anchorSlot)) {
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
      if (anchor && anchorSlot === 'layer') {
        // "Wear it with" a jacket: every outfit has it on (if it can go over the top).
        if (!fits(anchor) || (needWarmth && !warmEnough && !isWarmUpperPiece(anchor.item))) {
          continue;
        }
        current = bestAddition(core, current.scored, [anchor], scoreCtx, true);
      } else if (needWarmth && !warmEnough) {
        current = bestAddition(core, current.scored, warmLayers.filter(fits), scoreCtx, true);
      } else {
        current = bestAddition(core, current.scored, optionalLayers.filter(fits), scoreCtx, false);
      }
      if (!current) continue; // cold, and no warm layer to add
      const dressed = current.pieces.map((piece) => piece.item);
      current = bestAddition(
        current.pieces,
        current.scored,
        accessories.filter((extra) => !piecesClash([...dressed, extra.item])),
        scoreCtx,
        anchorSlot === 'accessory',
      );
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

/** Pieces two outfits have in common (accessories and the anchor don't count). */
function sharedPieces(a: Built, b: Built, anchorId: string | undefined): number {
  const counts = (p: Candidate) => p.item.slot !== 'accessory' && p.item.id !== anchorId;
  const ids = new Set(a.pieces.filter(counts).map((p) => p.item.id));
  return b.pieces.filter((p) => counts(p) && ids.has(p.item.id)).length;
}

/**
 * The piece that makes an outfit "different": its top or one-piece. With an anchor, the
 * anchor's first partner instead (the bottom for a kurta, the top for jeans), so "Wear it
 * with" shows the kurta with three different bottoms, not with one bottom and three shoes.
 */
function leadId(outfit: Built, anchorId: string | undefined): string | undefined {
  if (anchorId === undefined) return heroItem(outfit.pieces.map((piece) => piece.item))?.id;
  return outfit.pieces.find((piece) => piece.item.id !== anchorId && isCoreSlot(piece.item.slot))
    ?.item.id;
}

/**
 * Greedy: best first, then the best that shares at most `maxSharedPieces` with each pick and
 * (by default) has its own top or one-piece (or, with an anchor, its own partner piece).
 */
function pickDiverse(
  outfits: readonly Built[],
  count: number,
  anchorId: string | undefined,
): Built[] {
  const sorted = [...outfits].sort((a, b) => b.final - a.final || a.key.localeCompare(b.key));
  const picked: Built[] = [];
  for (const outfit of sorted) {
    if (picked.length === count) break;
    const diverse = picked.every(
      (other) =>
        sharedPieces(other, outfit, anchorId) <= CFG.maxSharedPieces &&
        !(CFG.distinctMainPiece && leadId(other, anchorId) === leadId(outfit, anchorId)),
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

  const anchorId = input.anchorItemId;
  const { relaxed, outfits } = relaxUntilFound(engine);
  if (outfits.length === 0) {
    const bySlot = candidatesBySlot(input.items, engine.filterCtx, new Set(RELAX_ORDER));
    const anchor = findAnchor(bySlot, anchorId);
    const templates = templatesFor(rules.templates, anchor?.item.slot);
    // Also when the occasion has no outfit shape for it (a set for an occasion with
    // separates only), which would otherwise read "No clean  for …".
    if (anchorId !== undefined && (!anchor || templates.length === 0)) {
      return {
        ...base,
        suggestions: [],
        relaxed: [],
        note: null,
        missing: `This piece isn't usually worn to ${rules.phrase}.`,
      };
    }
    const empty = templates.map((template) =>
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
  const lead = (outfit: Built) => leadId(outfit, anchorId);
  const shownHeroes = new Set(outfits.filter((outfit) => excluded.has(outfit.key)).map(lead));
  const candidates = outfits
    .filter((outfit) => !excluded.has(outfit.key))
    .map((outfit) =>
      shownHeroes.has(lead(outfit))
        ? { ...outfit, final: outfit.final * CFG.shownMainPieceFactor }
        : outfit,
    );
  const picked = pickDiverse(candidates, input.count ?? CFG.outfitsPerRequest, anchorId);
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
    missing: top
      ? null
      : anchorId === undefined
        ? `You've seen every outfit for ${rules.phrase} your clean clothes allow.`
        : `That's every outfit with this piece for ${rules.phrase}.`,
  };
}
