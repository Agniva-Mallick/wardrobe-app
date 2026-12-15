import { useId } from 'react';
import { COLORS } from '@/domain/colors';
import { ColorDot } from './ColorDot';
import { MAX_COLORS, type ItemDraft } from './itemDraft';

interface ColorPickerProps {
  value: ItemDraft['colors'];
  onChange: (colors: ItemDraft['colors']) => void;
  /** Detected from the photo: say so, so the user knows to check them. */
  detected: boolean;
  error: string | null;
}

/**
 * Toggle chips. Order matters (the first colour is the main one), so selected chips show their
 * number. A detected colour keeps the measured shade; a hand-picked one uses the palette shade.
 */
export function ColorPicker({ value, onChange, detected, error }: ColorPickerProps) {
  const hintId = useId();
  const full = value.length >= MAX_COLORS;
  return (
    <fieldset data-invalid={error ? true : undefined} aria-describedby={hintId}>
      <legend className="font-medium">Colours</legend>
      <p id={hintId} className="mt-0.5 mb-2 text-sm text-stone-500">
        {detected && value.length > 0
          ? 'Detected from the photo. Tap to fix; the main colour goes first.'
          : 'Tap the main colour first, then any others.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {COLORS.map((color) => {
          const index = value.findIndex((chosen) => chosen.id === color.id);
          const checked = index !== -1;
          return (
            <label
              key={color.id}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white pr-3 pl-2 text-sm font-medium select-none has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:text-brand-800 has-focus-visible:ring-2 has-focus-visible:ring-brand-700 has-disabled:cursor-not-allowed has-disabled:opacity-40"
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && full}
                onChange={() => {
                  onChange(
                    checked
                      ? value.filter((chosen) => chosen.id !== color.id)
                      : [...value, { id: color.id, hex: color.hex }],
                  );
                }}
                className="sr-only"
              />
              {checked ? (
                <span
                  aria-hidden
                  className="flex size-6 items-center justify-center rounded-full text-xs font-bold text-white ring-1 ring-black/15 ring-inset"
                  style={{ backgroundColor: value[index]?.hex ?? color.hex }}
                >
                  <span className="rounded-full bg-black/45 px-1">{index + 1}</span>
                </span>
              ) : (
                <ColorDot hex={color.hex} className="size-6" />
              )}
              {color.label}
            </label>
          );
        })}
      </div>
      {error ? <p className="mt-1.5 text-sm text-red-700">{error}</p> : null}
    </fieldset>
  );
}
