import { SLOTS, subcategoryLabel, type SlotId } from '@/domain/categories';
import { colorLabel } from '@/domain/colors';
import { fabricLabel, styleFamilyLabel } from '@/domain/itemAttributes';
import type { HarmonyResult } from './colourHarmony';
import { ENGINE_CONFIG } from './config';
import { isWarmUpperPiece, type Candidate } from './filters';
import type { OccasionRules } from './occasionRules';
import {
  daysSinceWorn,
  fabricBreathability,
  heroItem,
  type OutfitScore,
  type ScoreContext,
} from './score';
import type { EngineItem, RelaxStep, ScoreComponent, Weather } from './types';

const CFG = ENGINE_CONFIG;

const lower = (text: string) => text.toLowerCase();
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "a", "a and b", "a, b and c" */
export function listJoin(words: readonly string[], last = 'and'): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1) ?? ''}`;
}

const colourName = (id: string) => lower(colorLabel(id));

function colourReason(harmony: HarmonyResult): string | null {
  const accents = harmony.accents.map(colourName);
  const neutrals = harmony.neutrals.map(colourName);
  const [a, b] = accents;
  switch (harmony.kind) {
    case 'neutral':
      return neutrals.length > 1
        ? `${capitalise(listJoin(neutrals.slice(0, 3)))} always work together`
        : `Head-to-toe ${neutrals[0] ?? 'neutrals'}`;
    case 'accent':
      if (a === undefined) return null;
      if (neutrals.length === 0) return null;
      return `${capitalise(listJoin(neutrals.slice(0, 2)))} ${neutrals.length > 1 ? 'let' : 'lets'} the ${a} stand out`;
    case 'tonal':
      return a === undefined ? null : `Tone-on-tone ${listJoin(accents)}`;
    case 'analogous':
      return `${capitalise(a ?? '')} and ${b ?? ''} sit side by side on the colour wheel`;
    case 'complementary':
      return `${capitalise(a ?? '')} and ${b ?? ''} are complementary colours`;
    case 'triadic':
      return `${capitalise(a ?? '')} and ${b ?? ''} balance each other`;
    default:
      return null;
  }
}

function weatherReason(items: readonly EngineItem[], weather: Weather | null, ctx: ScoreContext) {
  const flags = ctx.weather;
  if (!weather || !flags) return null;
  const clothes = items.filter((item) => item.slot !== 'footwear' && item.slot !== 'accessory');
  const max = Math.round(weather.maxC);
  const min = Math.round(weather.minC);

  if (flags.cold) {
    const warm =
      items.find((item) => item.slot === 'layer' && isWarmUpperPiece(item)) ??
      items.find(isWarmUpperPiece);
    return warm ? `${warm.name} keeps you warm at ${String(min)}°C` : null;
  }
  if (flags.humid) {
    const breathable = clothes.every(
      (item) => fabricBreathability(item.fabric) >= CFG.weather.breathableAtLeast,
    );
    if (!breathable) return null;
    const fabrics = [...new Set(clothes.map((item) => item.fabric ?? ''))].map((f) =>
      lower(fabricLabel(f)),
    );
    const verb = fabrics.length > 1 ? 'breathe' : 'breathes';
    return `${capitalise(listJoin(fabrics))} ${verb} in humid ${String(max)}°C`;
  }
  if (flags.hot && clothes.every((item) => item.warmth <= 1)) {
    return `Light pieces for ${String(max)}°C`;
  }
  if (flags.rainPossible) {
    const sensitive = items.some(
      (item) => item.fabric !== null && CFG.weather.rainAvoidSoft.includes(item.fabric),
    );
    return sensitive
      ? null
      : `Nothing that minds the rain (${String(Math.round(weather.rainChance))}% chance)`;
  }
  return null;
}

export function agoText(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${String(days)} days ago`;
}

function durationText(days: number): string {
  if (days >= 60) return `${String(Math.floor(days / 30))} months`;
  if (days >= 30) return 'a month';
  return `${String(Math.floor(days / 7))} weeks`;
}

function freshnessReason(items: readonly EngineItem[], ctx: ScoreContext): string | null {
  const main = heroItem(items);
  if (!main) return null;
  // No "first outing" reason: in a newly added closet everything is unworn, so it says nothing.
  const days = daysSinceWorn(main, ctx.date);
  if (days !== null && days >= CFG.freshness.freshAfterDays) {
    return `${main.name}: not worn in ${durationText(days)}`;
  }
  return null;
}

function preferenceReason(items: readonly EngineItem[], ctx: ScoreContext): string | null {
  const ordered = [...items].sort(
    (a, b) => Number(b.slot !== 'accessory') - Number(a.slot !== 'accessory'),
  );
  const tagged = ordered.find((item) => item.occasionTags.includes(ctx.occasion));
  if (tagged) return `${tagged.name}: you tagged it for ${ctx.rules.phrase}`;
  const favourite = ordered.find((item) => item.favorite);
  if (favourite) return `${favourite.name}: one of your favourites`;
  const liked = ordered.find((item) => (ctx.feedback[item.id]?.likes ?? 0) > 0);
  return liked ? `${liked.name}: you liked it before` : null;
}

/** Only the hero piece's colours count ("Red and white for Durga Puja"). */
function occasionColourReason(items: readonly EngineItem[], rules: OccasionRules): string | null {
  const prefer = (rules.colours?.prefer ?? []) as readonly string[];
  const colours = (heroItem(items)?.colors ?? []).filter((colour) => prefer.includes(colour));
  if (colours.length === 0) return null;
  return `${capitalise(listJoin(colours.map(colourName)))} for ${rules.phrase}`;
}

/**
 * Plain-English reasons: the strongest score components (weight × score) that have something
 * true to say, at most 3. A component scoring below `minScore` is never given as a reason.
 */
export function outfitReasons(
  pieces: readonly Candidate[],
  result: OutfitScore,
  weather: Weather | null,
  ctx: ScoreContext,
): string[] {
  const items = pieces.map((piece) => piece.item);
  const texts: Record<ScoreComponent, () => string | null> = {
    colour: () => colourReason(result.harmony),
    formality: () =>
      ctx.rules.target >= CFG.reasons.formalityFromTarget
        ? `Dressed right for ${ctx.rules.phrase}`
        : null,
    weather: () => weatherReason(items, weather, ctx),
    freshness: () => freshnessReason(items, ctx),
    preference: () => preferenceReason(items, ctx),
    occasionColours: () => occasionColourReason(items, ctx.rules),
  };
  const strength = (name: ScoreComponent, score: number) =>
    CFG.weights[name] * score * CFG.reasons.priority[name];
  const ranked = (Object.entries(result.components) as [ScoreComponent, number][])
    .filter(([, score]) => score >= CFG.reasons.minScore)
    .sort(([nameA, a], [nameB, b]) => strength(nameB, b) - strength(nameA, a));
  const reasons: string[] = [];
  for (const [name] of ranked) {
    const text = texts[name]();
    if (text !== null) reasons.push(text);
    if (reasons.length === CFG.reasons.max) break;
  }
  // Never show a suggestion with no reason at all.
  if (reasons.length === 0 && (result.components.formality ?? 0) >= CFG.reasons.minScore) {
    reasons.push(`Right for ${ctx.rules.phrase}`);
  }
  return reasons;
}

// ---- Notes when rules were relaxed, and "what's missing" -------------------------------------

const slotPlural = (slot: SlotId) => lower(SLOTS.find((s) => s.id === slot)?.plural ?? slot);

export interface NoteContext {
  rules: OccasionRules;
  weather: Weather | null;
  ctx: ScoreContext;
  /** The top suggestion's pieces (each relaxed step is needed by every outfit, so by this one). */
  pieces: readonly Candidate[];
}

function stepNote(step: RelaxStep, { rules, weather, ctx, pieces }: NoteContext): string | null {
  const breaking = pieces.find((piece) => piece.breaks.includes(step))?.item;
  switch (step) {
    case 'repeat': {
      if (!breaking) return null;
      const days = daysSinceWorn(breaking, ctx.date) ?? 0;
      return `Not enough fresh ${slotPlural(breaking.slot)} for ${rules.phrase}, so here's one you wore ${agoText(days)}.`;
    }
    case 'formality': {
      const casual = breaking ? breaking.formality < rules.formality[0] : false;
      return casual
        ? `Nothing in your closet is quite dressy enough for ${rules.phrase}, so this is a little more casual than usual.`
        : `Nothing in your closet is quite casual enough for ${rules.phrase}, so this is a little dressier than usual.`;
    }
    case 'style': {
      const styles = rules.styles.map((style) => lower(styleFamilyLabel(style)));
      const used = breaking ? lower(styleFamilyLabel(breaking.style)) : 'other';
      return `No complete ${listJoin(styles, 'or')} outfit for ${rules.phrase}, so this includes ${used} pieces.`;
    }
    case 'weather': {
      if (!weather || !ctx.weather) return null;
      const items = pieces.map((piece) => piece.item);
      if (ctx.weather.cold && !items.some(isWarmUpperPiece)) {
        return `It'll be ${String(Math.round(weather.minC))}°C and there's no clean warm layer that fits, so take one along if you can.`;
      }
      if (
        breaking &&
        ctx.weather.cold &&
        CFG.weather.coldAvoidHard.includes(breaking.subcategory)
      ) {
        return `It'll be ${String(Math.round(weather.minC))}°C, but nothing longer than ${lower(subcategoryLabel(breaking.subcategory))} is clean.`;
      }
      if (breaking?.warmth !== undefined && breaking.warmth >= 3 && ctx.weather.scorching) {
        return `It'll be ${String(Math.round(weather.maxC))}°C, but nothing lighter fits, so this includes a warm piece.`;
      }
      return `Rain is likely (${String(Math.round(weather.rainChance))}%), but every option includes suede.`;
    }
  }
}

export function relaxationNote(relaxed: readonly RelaxStep[], context: NoteContext): string | null {
  const notes = relaxed.map((step) => stepNote(step, context)).filter((note) => note !== null);
  return notes.length > 0 ? notes.join(' ') : null;
}

/**
 * When nothing works even with every rule relaxed: which slots are empty, e.g. "No clean
 * footwear for the gym." or "No clean bottoms or sets for haldi.".
 */
export function missingText(
  emptySlotsPerTemplate: readonly (readonly SlotId[])[],
  rules: OccasionRules,
  closetEmpty: boolean,
): string {
  if (closetEmpty) return 'Add some clothes to your closet to get suggestions.';
  // A template has every slot filled, but nothing goes together (say, only a kurta and shorts).
  if (emptySlotsPerTemplate.some((slots) => slots.length === 0)) {
    return `Your clean clothes don't make a complete outfit for ${rules.phrase}.`;
  }
  const inEvery =
    emptySlotsPerTemplate[0]?.filter((slot) =>
      emptySlotsPerTemplate.every((slots) => slots.includes(slot)),
    ) ?? [];
  const slots =
    inEvery.length > 0
      ? inEvery.slice(0, 1)
      : [
          ...new Set(
            emptySlotsPerTemplate.map((slots) => slots[0]).filter((slot) => slot !== undefined),
          ),
        ];
  return `No clean ${listJoin(slots.map(slotPlural), 'or')} for ${rules.phrase}.`;
}
