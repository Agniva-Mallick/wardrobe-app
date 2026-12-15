import type { SlotId } from '@/domain/categories';
import { ENGINE_CONFIG } from './config';
import { daysBetween } from './dates';
import type { OccasionRules } from './occasionRules';
import type { EngineItem, IsoDate, RelaxStep } from './types';
import type { WeatherFlags } from './weather';

const CFG = ENGINE_CONFIG;

/** The order rules are relaxed in (owner's decision: wrong weather is worse than formality). */
export const RELAX_ORDER: readonly RelaxStep[] = ['repeat', 'formality', 'style', 'weather'];

/** Shoes and accessories go with a wider range of outfits than clothes. */
const LOOSE_FORMALITY_SLOTS: ReadonlySet<SlotId> = new Set(['footwear', 'accessory']);
/** A watch or a bag doesn't make an outfit "western" or "ethnic". */
const STYLE_FREE_SLOTS: ReadonlySet<SlotId> = new Set(['footwear', 'accessory']);

export interface FilterContext {
  rules: OccasionRules;
  date: IsoDate;
  weather: WeatherFlags | null;
}

/**
 * Which relaxable rules an item breaks for this occasion: `[]` = fits every rule, `null` =
 * excluded by a rule that is never relaxed (not clean, archived, not allowed for the occasion,
 * or too far from the dress code even after widening).
 */
export function ruleBreaks(item: EngineItem, ctx: FilterContext): RelaxStep[] | null {
  const { rules } = ctx;
  if (item.archived || item.status !== 'clean') return null;
  if (rules.only && !(rules.only as readonly string[]).includes(item.subcategory)) return null;

  const breaks: RelaxStep[] = [];

  if (item.lastWornOn !== null) {
    const days = daysBetween(item.lastWornOn, ctx.date);
    if (days < CFG.minDaysBetweenWears[item.slot]) breaks.push('repeat');
  }

  const loose = LOOSE_FORMALITY_SLOTS.has(item.slot) ? CFG.formality.relaxBy : 0;
  const [min, max] = rules.formality;
  const distance = Math.max(min - loose - item.formality, item.formality - (max + loose), 0);
  if (distance > CFG.formality.relaxBy) return null;
  if (distance > 0) breaks.push('formality');

  if (
    !STYLE_FREE_SLOTS.has(item.slot) &&
    !(rules.styles as readonly string[]).includes(item.style)
  ) {
    if (!(rules.widerStyles as readonly string[]).includes(item.style)) return null;
    breaks.push('style');
  }

  if (ctx.weather) {
    const tooWarm = ctx.weather.scorching && item.warmth >= 3;
    const rainHates =
      ctx.weather.rainLikely &&
      item.fabric !== null &&
      CFG.weather.rainAvoidHard.includes(item.fabric);
    const tooBare = ctx.weather.cold && CFG.weather.coldAvoidHard.includes(item.subcategory);
    if (tooWarm || rainHates || tooBare) breaks.push('weather');
  }
  return breaks;
}

export interface Candidate {
  item: EngineItem;
  /** Relaxed rules this item needed (empty for a rule-abiding item). */
  breaks: RelaxStep[];
}

/** Items allowed under the given relaxations, grouped by slot. */
export function candidatesBySlot(
  items: readonly EngineItem[],
  ctx: FilterContext,
  relaxed: ReadonlySet<RelaxStep>,
): Map<SlotId, Candidate[]> {
  const bySlot = new Map<SlotId, Candidate[]>();
  for (const item of items) {
    const breaks = ruleBreaks(item, ctx);
    if (breaks === null || breaks.some((step) => !relaxed.has(step))) continue;
    const list = bySlot.get(item.slot) ?? [];
    list.push({ item, breaks });
    bySlot.set(item.slot, list);
  }
  return bySlot;
}

const P = CFG.pairing;

/** True if two pieces never go together (kurta + shorts, saree + sports shoes). */
export function piecesClash(items: readonly EngineItem[]): boolean {
  const subs = items.map((item) => item.subcategory);
  return P.clashes.some(
    ([a, b]) => subs.some((sub) => a.includes(sub)) && subs.some((sub) => b.includes(sub)),
  );
}

/** Can this layer go over the outfit's top or one-piece? */
export function layerFits(layer: EngineItem, main: EngineItem | undefined): boolean {
  const allowed = P.layerOver[layer.subcategory];
  return allowed === undefined || (main !== undefined && allowed.includes(main.subcategory));
}

/** Cold: the outfit needs something warm on top (a sherwani counts; a cotton shirt doesn't). */
export function isWarmUpperPiece(item: EngineItem): boolean {
  return (
    (item.slot === 'layer' || item.slot === 'top' || item.slot === 'one_piece') &&
    item.warmth >= CFG.weather.coldMinWarmth
  );
}
