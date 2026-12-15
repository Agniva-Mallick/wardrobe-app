import { isWashableSlot } from '@/domain/categories';
import type { OccasionId } from '@/domain/occasions';
import { colourHarmony, type HarmonyResult } from './colourHarmony';
import { ENGINE_CONFIG } from './config';
import { daysBetween } from './dates';
import type { Candidate } from './filters';
import { isWarmUpperPiece } from './filters';
import type { OccasionRules } from './occasionRules';
import type { EngineItem, IsoDate, ItemFeedback, ScoreComponent, WearRecord } from './types';
import type { WeatherFlags } from './weather';

const CFG = ENGINE_CONFIG;

export interface ScoreContext {
  occasion: OccasionId;
  rules: OccasionRules;
  date: IsoDate;
  weather: WeatherFlags | null;
  /** Item id → days on which it was worn to this occasion. */
  sameOccasionWears: ReadonlyMap<string, readonly IsoDate[]>;
  feedback: Readonly<Record<string, ItemFeedback>>;
  reserved: ReadonlySet<string>;
  /** Filled by `pieceScores`; start with an empty map per request. */
  cache: Map<string, PieceScores>;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const warmthIndex = (warmth: number) => Math.min(2, Math.max(0, Math.round(warmth) - 1));

/** Wear history → per item, the days it was worn to this occasion. */
export function sameOccasionIndex(
  history: readonly WearRecord[],
  occasion: OccasionId,
): Map<string, IsoDate[]> {
  const index = new Map<string, IsoDate[]>();
  for (const wear of history) {
    if (wear.occasion !== occasion) continue;
    const days = index.get(wear.itemId) ?? [];
    days.push(wear.wornOn);
    index.set(wear.itemId, days);
  }
  return index;
}

// ---- Per-piece scores (0–1) -----------------------------------------------------------------

/**
 * Closeness to the occasion's ideal dress level. Shoes and accessories get some slack (juttis
 * suit a wedding); off-style shoes (sneakers at haldi) score less.
 */
export function formalityFit(item: EngineItem, rules: OccasionRules): number {
  const loose = item.slot === 'footwear' || item.slot === 'accessory';
  const distance = Math.max(
    0,
    Math.abs(item.formality - rules.target) - (loose ? CFG.formality.looseSlotTolerance : 0),
  );
  const fit = clamp01(1 - distance / CFG.formality.span);
  const onStyle =
    item.slot === 'accessory' || (rules.styles as readonly string[]).includes(item.style);
  return onStyle ? fit : fit * CFG.formality.offStyleFactor;
}

export function fabricBreathability(fabric: string | null): number {
  if (fabric === null) return CFG.weather.unknownFabric;
  return CFG.weather.breathability[fabric] ?? CFG.weather.unknownFabric;
}

/** Undefined when there's no forecast. */
export function weatherFit(item: EngineItem, weather: WeatherFlags | null): number | undefined {
  if (!weather) return undefined;
  const W = CFG.weather;
  const w = warmthIndex(item.warmth);
  const clothing = item.slot !== 'footwear' && item.slot !== 'accessory';
  let fit: number;
  if (weather.cold) fit = (item.slot === 'layer' ? W.coldLayerWarmth : W.coldWarmth)[w] ?? 1;
  else if (weather.hot) {
    fit = W.hotWarmth[w] ?? 1;
    if (weather.humid && clothing) fit *= fabricBreathability(item.fabric);
  } else if (weather.warm) fit = W.warmWarmth[w] ?? 1;
  else fit = W.mildWarmth[w] ?? 1;
  if (weather.rainPossible && item.fabric !== null && W.rainAvoidSoft.includes(item.fabric)) {
    fit *= W.rainSoftFactor;
  }
  return fit;
}

export function daysSinceWorn(item: EngineItem, date: IsoDate): number | null {
  return item.lastWornOn === null ? null : daysBetween(item.lastWornOn, date);
}

export function freshness(item: EngineItem, ctx: ScoreContext): number {
  const F = CFG.freshness;
  const days = daysSinceWorn(item, ctx.date);
  let fresh = days === null ? 1 : clamp01(days / F.freshAfterDays);
  const sameOccasion = ctx.sameOccasionWears.get(item.id) ?? [];
  if (sameOccasion.some((day) => daysBetween(day, ctx.date) < F.sameOccasionDays)) {
    fresh *= F.sameOccasionFactor;
  }
  if (isWashableSlot(item.slot) && item.wearsSinceWash >= item.wearsBeforeWash) {
    fresh *= F.dueForWashFactor;
  }
  return fresh;
}

export function preference(item: EngineItem, ctx: ScoreContext): number {
  const P = CFG.preference;
  const feedback = ctx.feedback[item.id];
  let score = P.base + (item.favorite ? P.favourite : 0);
  if (feedback) {
    score += Math.min(P.maxLikes, feedback.likes * P.perLike);
    score -= Math.min(P.maxSkips, feedback.skips * P.perSkip);
  }
  if (item.occasionTags.includes(ctx.occasion)) score += P.occasionTag;
  return clamp01(score);
}

/** Does this item carry the occasion's customary colours? Undefined if it has none. */
export function occasionColourFit(item: EngineItem, rules: OccasionRules): number | undefined {
  const customs = rules.colours;
  if (!customs) return undefined;
  const O = CFG.occasionColours;
  const [main, ...rest] = item.colors;
  if (main !== undefined && (customs.avoid as readonly string[] | undefined)?.includes(main)) {
    return O.avoided;
  }
  const prefer = customs.prefer as readonly string[];
  if (main !== undefined && prefer.includes(main)) return O.primaryMatch;
  if (rest.some((colour) => prefer.includes(colour))) return O.secondaryMatch;
  return O.noMatch;
}

// ---- Weighted means --------------------------------------------------------------------------

type Parts = Partial<Record<ScoreComponent, number>>;

export function weightedScore(components: Parts): number {
  let total = 0;
  let weights = 0;
  for (const [name, value] of Object.entries(components) as [ScoreComponent, number][]) {
    const weight = CFG.weights[name];
    total += weight * value;
    weights += weight;
  }
  return weights === 0 ? 0 : total / weights;
}

/** Per-item scores that don't depend on the rest of the outfit (memoised per request). */
export interface PieceScores {
  formality: number;
  weather: number | undefined;
  freshness: number;
  preference: number;
  occasionColours: number | undefined;
}

export function pieceScores(item: EngineItem, ctx: ScoreContext): PieceScores {
  let scores = ctx.cache.get(item.id);
  if (!scores) {
    scores = {
      formality: formalityFit(item, ctx.rules),
      weather: weatherFit(item, ctx.weather),
      freshness: freshness(item, ctx),
      preference: preference(item, ctx),
      occasionColours: occasionColourFit(item, ctx.rules),
    };
    ctx.cache.set(item.id, scores);
  }
  return scores;
}

/** Score for one item on its own (no colour harmony): used to keep the best few per slot. */
export function itemScore(candidate: Candidate, ctx: ScoreContext): number {
  const { item } = candidate;
  const piece = pieceScores(item, ctx);
  const parts: Parts = {
    formality: piece.formality,
    freshness: piece.freshness,
    preference: piece.preference,
  };
  if (piece.weather !== undefined) parts.weather = piece.weather;
  if (piece.occasionColours !== undefined && isMainPiece(item)) {
    parts.occasionColours = piece.occasionColours;
  }
  let score = weightedScore(parts);
  if (candidate.breaks.length > 0) score *= CFG.relaxedItemFactor;
  if (ctx.reserved.has(item.id)) score *= CFG.reservedFactor;
  return score;
}

// ---- Outfit ----------------------------------------------------------------------------------

/** The piece people notice first: the set/saree, else the top. */
export function heroItem(items: readonly EngineItem[]): EngineItem | undefined {
  return (
    items.find((item) => item.slot === 'one_piece') ?? items.find((item) => item.slot === 'top')
  );
}

/**
 * Colour customs for the whole outfit, led by the hero piece: hero in a customary colour = 1;
 * only a supporting piece or a secondary colour = partial; any main piece in an avoided colour
 * (black at haldi) = very low. Undefined when the occasion has no customs.
 */
export function occasionColoursOfOutfit(
  items: readonly EngineItem[],
  rules: OccasionRules,
): number | undefined {
  const customs = rules.colours;
  if (!customs) return undefined;
  const O = CFG.occasionColours;
  const main = items.filter(isMainPiece);
  const avoid = (customs.avoid ?? []) as readonly string[];
  const prefer = customs.prefer as readonly string[];
  if (main.some((item) => item.colors[0] !== undefined && avoid.includes(item.colors[0]))) {
    return O.avoided;
  }
  const hero = heroItem(items);
  if (hero?.colors[0] !== undefined && prefer.includes(hero.colors[0])) return O.primaryMatch;
  const anywhere = main.some((item) => item.colors.some((colour) => prefer.includes(colour)));
  return anywhere ? O.secondaryMatch : O.noMatch;
}

export interface OutfitScore {
  score: number;
  components: Parts;
  harmony: HarmonyResult;
}

/** Pieces that show what the outfit is "about" (not shoes or accessories). */
export const isMainPiece = (item: EngineItem) =>
  item.slot === 'top' ||
  item.slot === 'bottom' ||
  item.slot === 'one_piece' ||
  item.slot === 'layer';

const mean = (sum: number, weights: number) => (weights === 0 ? undefined : sum / weights);

export function outfitScore(pieces: readonly Candidate[], ctx: ScoreContext): OutfitScore {
  const items = pieces.map((piece) => piece.item);
  const harmony = colourHarmony(items);
  const components: Parts = { colour: harmony.score };

  let formality = 0;
  let formalityWeights = 0;
  let weather = 0;
  let weatherCount = 0;
  let fresh = 0;
  let freshWeights = 0;
  let pref = 0;

  for (const item of items) {
    const piece = pieceScores(item, ctx);
    const formalityWeight = item.slot === 'accessory' ? CFG.formality.accessoryWeight : 1;
    formality += formalityWeight * piece.formality;
    formalityWeights += formalityWeight;
    if (item.slot !== 'accessory') {
      weather += piece.weather ?? 1;
      weatherCount += 1;
    }
    const freshWeight = CFG.freshness.slotWeight[item.slot];
    fresh += freshWeight * piece.freshness;
    freshWeights += freshWeight;
    pref += piece.preference;
  }

  components.formality = mean(formality, formalityWeights) ?? 0;
  if (ctx.weather) {
    let fit = mean(weather, weatherCount) ?? 1;
    // Allowed only after relaxing the weather rule: it's cold and nothing warm is on top.
    if (ctx.weather.cold && !items.some(isWarmUpperPiece)) fit *= CFG.weather.noWarmLayerFactor;
    components.weather = fit;
  }
  const freshMean = mean(fresh, freshWeights);
  if (freshMean !== undefined) components.freshness = freshMean;
  components.preference = mean(pref, items.length) ?? CFG.preference.base;
  const customs = occasionColoursOfOutfit(items, ctx.rules);
  if (customs !== undefined) components.occasionColours = customs;

  let score = weightedScore(components);
  for (const piece of pieces) {
    if (piece.breaks.length > 0) score *= CFG.relaxedItemFactor;
  }
  if (items.some((item) => ctx.reserved.has(item.id))) score *= CFG.reservedFactor;
  return { score, components, harmony };
}
