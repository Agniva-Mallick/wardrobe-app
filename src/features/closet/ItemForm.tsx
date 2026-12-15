import { Heart, Minus, Plus } from 'lucide-react';
import { useId } from 'react';
import { ChoiceChips, MultiChoiceChips } from '@/components/ui/ChoiceChips';
import { isWashableSlot, SLOTS, subcategoriesFor, type SlotId } from '@/domain/categories';
import {
  FABRICS,
  FORMALITY_LEVELS,
  PATTERNS,
  STYLE_FAMILIES,
  WARMTH_LEVELS,
} from '@/domain/itemAttributes';
import { itemDisplayName } from '@/domain/itemName';
import { OCCASIONS } from '@/domain/occasions';
import { ColorPicker } from './ColorPicker';
import { draftProblems, type ItemDraft } from './itemDraft';
import type { ItemDraftState } from './useItemDraft';

interface ItemFormProps {
  state: ItemDraftState;
  /** Show "pick a type" etc. only after a save attempt, not while the user is still filling in. */
  showErrors: boolean;
  colorsDetected: boolean;
  /** Bulk add's short card: optional fields folded into one "More details" section. */
  quick?: boolean;
}

const input =
  'min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100';

/** What the item will be called if the name is left empty (shown as the placeholder). */
function automaticName(draft: ItemDraft): string | null {
  if (draft.subcategory === null) return null;
  return itemDisplayName({
    name: null,
    subcategory: draft.subcategory,
    colors: draft.colors.map((color) => color.id),
    pattern: draft.pattern,
    fabric: draft.fabric,
  });
}

/**
 * The tagging form. Only "what is it" and colour are required; picking the type pre-fills
 * style, formality, warmth and wash count (under "Fine-tune"), so most items take 3 taps.
 */
export function ItemForm({ state, showErrors, colorsDetected, quick = false }: ItemFormProps) {
  const ids = useId();
  const { draft, update, setSubcategory } = state;
  const problems = showErrors ? draftProblems(draft) : [];
  const washable = draft.slot === null || isWashableSlot(draft.slot);

  function pickSlot(slot: SlotId) {
    update('slot', slot);
    if (
      draft.subcategory !== null &&
      !subcategoriesFor(slot).some((s) => s.id === draft.subcategory)
    ) {
      update('subcategory', null);
    }
  }

  const extras = (
    <>
      <div>
        <label htmlFor={`${ids}-name`} className="mb-1.5 block font-medium">
          Name <span className="font-normal text-stone-500">(optional)</span>
        </label>
        <input
          id={`${ids}-name`}
          value={draft.name}
          maxLength={80}
          onChange={(event) => {
            update('name', event.target.value);
          }}
          placeholder={automaticName(draft) ?? 'e.g. Didi’s wedding lehenga'}
          className={input}
        />
      </div>

      <ChoiceChips
        legend="Pattern"
        options={PATTERNS.map((p) => ({ value: p.id, label: p.label }))}
        value={draft.pattern}
        onChange={(pattern) => {
          update('pattern', pattern);
        }}
      />
      <ChoiceChips
        legend="Fabric"
        options={FABRICS.map((f) => ({ value: f.id, label: f.label }))}
        value={draft.fabric}
        onChange={(fabric) => {
          update('fabric', fabric);
        }}
      />

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-stone-300 bg-white px-4 font-medium has-checked:border-rose-400 has-checked:bg-rose-50 has-focus-visible:ring-2 has-focus-visible:ring-brand-700">
        <input
          type="checkbox"
          checked={draft.favorite}
          onChange={(event) => {
            update('favorite', event.target.checked);
          }}
          className="sr-only"
        />
        <Heart
          aria-hidden
          className={`size-5 ${draft.favorite ? 'fill-rose-500 text-rose-500' : 'text-stone-500'}`}
        />
        Favourite
      </label>
    </>
  );

  const fineTune = (
    <>
      <ChoiceChips
        legend="Style"
        options={STYLE_FAMILIES.map((s) => ({ value: s.id, label: s.label }))}
        value={draft.style}
        onChange={(style) => {
          update('style', style);
        }}
      />
      <ChoiceChips
        legend="How dressy?"
        options={FORMALITY_LEVELS.map((f) => ({ value: f.value, label: f.label }))}
        value={draft.formality}
        onChange={(formality) => {
          update('formality', formality);
        }}
      />
      <ChoiceChips
        legend="Warmth"
        options={WARMTH_LEVELS.map((w) => ({ value: w.value, label: w.label }))}
        value={draft.warmth}
        onChange={(warmth) => {
          update('warmth', warmth);
        }}
      />
      {washable ? (
        <fieldset>
          <legend className="mb-2 font-medium">Wash after how many wears?</legend>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="One wear fewer"
              disabled={draft.wearsBeforeWash <= 1}
              onClick={() => {
                update('wearsBeforeWash', draft.wearsBeforeWash - 1);
              }}
              className="flex size-12 items-center justify-center rounded-xl border border-stone-300 bg-white disabled:opacity-40"
            >
              <Minus aria-hidden className="size-5" />
            </button>
            <output aria-live="polite" className="min-w-16 text-center text-lg font-semibold">
              {draft.wearsBeforeWash}
            </output>
            <button
              type="button"
              aria-label="One wear more"
              disabled={draft.wearsBeforeWash >= 50}
              onClick={() => {
                update('wearsBeforeWash', draft.wearsBeforeWash + 1);
              }}
              className="flex size-12 items-center justify-center rounded-xl border border-stone-300 bg-white disabled:opacity-40"
            >
              <Plus aria-hidden className="size-5" />
            </button>
          </div>
        </fieldset>
      ) : null}
      <MultiChoiceChips
        legend="Especially good for (optional)"
        options={OCCASIONS.map((o) => ({ value: o.id, label: o.label }))}
        values={draft.occasionTags}
        onChange={(tags) => {
          update('occasionTags', tags);
        }}
      />
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <div data-invalid={problems.includes('subcategory') ? true : undefined}>
        <ChoiceChips
          legend="What is it?"
          options={SLOTS.map((slot) => ({ value: slot.id, label: slot.label }))}
          value={draft.slot}
          onChange={pickSlot}
        />
        {draft.slot ? (
          <ChoiceChips
            className="mt-3"
            legend={`Which ${SLOTS.find((slot) => slot.id === draft.slot)?.label.toLowerCase() ?? 'kind'}?`}
            options={subcategoriesFor(draft.slot).map((sub) => ({
              value: sub.id,
              label: sub.label,
            }))}
            value={draft.subcategory}
            onChange={setSubcategory}
          />
        ) : null}
        {problems.includes('subcategory') ? (
          <p className="mt-1.5 text-sm text-red-700">
            {draft.slot ? 'Pick which one it is.' : 'Pick what it is.'}
          </p>
        ) : null}
      </div>

      <ColorPicker
        value={draft.colors}
        onChange={(colors) => {
          update('colors', colors);
        }}
        detected={colorsDetected}
        error={problems.includes('colors') ? 'Pick at least one colour.' : null}
      />

      {quick ? (
        // Bulk add: everything optional in one closed section, so a card is type → colour → next.
        <details className="rounded-xl border border-stone-200 bg-white">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">
            More details{' '}
            <span className="ml-1.5 text-sm font-normal text-stone-500">(optional)</span>
          </summary>
          <div className="flex flex-col gap-6 px-4 pb-5">
            {extras}
            {fineTune}
          </div>
        </details>
      ) : (
        <>
          {extras}
          <details className="rounded-xl border border-stone-200 bg-white">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">
              Fine-tune{' '}
              <span className="ml-1.5 text-sm font-normal text-stone-500">
                (filled in from the type)
              </span>
            </summary>
            <div className="flex flex-col gap-6 px-4 pb-5">{fineTune}</div>
          </details>
        </>
      )}
    </div>
  );
}
