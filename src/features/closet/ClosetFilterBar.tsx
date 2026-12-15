import { Search, SlidersHorizontal } from 'lucide-react';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { SLOTS } from '@/domain/categories';
import { COLORS } from '@/domain/colors';
import { ITEM_STATUSES, STYLE_FAMILIES } from '@/domain/itemAttributes';
import { ColorDot } from './ColorDot';
import type { ClosetFilters } from './filterItems';

interface ClosetFilterBarProps {
  filters: ClosetFilters;
  onChange: (filters: ClosetFilters) => void;
}

const ALL = 'all';
const SLOT_OPTIONS = [
  { value: ALL, label: 'All' } as const,
  ...SLOTS.map((slot) => ({ value: slot.id, label: slot.plural })),
];
const STATUS_OPTIONS = [
  { value: ALL, label: 'Any status' } as const,
  ...ITEM_STATUSES.map((status) => ({ value: status.id, label: status.short })),
];
const STYLE_OPTIONS = [
  { value: ALL, label: 'Any style' } as const,
  ...STYLE_FAMILIES.map((style) => ({ value: style.id, label: style.label })),
];

/** null in the filters = the "All"/"Any" chip. */
function fromChip<T extends string>(value: T): Exclude<T, typeof ALL> | null {
  return value === ALL ? null : (value as Exclude<T, typeof ALL>);
}

export function ClosetFilterBar({ filters, onChange }: ClosetFilterBarProps) {
  const extraCount = [filters.style, filters.color].filter((value) => value !== null).length;

  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">Search your closet</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-400"
        />
        <input
          type="search"
          value={filters.q}
          onChange={(event) => {
            onChange({ ...filters, q: event.target.value });
          }}
          placeholder="Search: navy kurta, silk, Riya…"
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white pr-4 pl-11 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
        />
      </label>

      <ChoiceChips
        legend="Type"
        hideLegend
        scroll
        options={SLOT_OPTIONS}
        value={filters.slot ?? ALL}
        onChange={(value) => {
          onChange({ ...filters, slot: fromChip(value) });
        }}
      />
      <ChoiceChips
        legend="Status"
        hideLegend
        scroll
        options={STATUS_OPTIONS}
        value={filters.status ?? ALL}
        onChange={(value) => {
          onChange({ ...filters, status: fromChip(value) });
        }}
      />

      <details className="group rounded-xl border border-stone-200 bg-white" open={extraCount > 0}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal aria-hidden className="size-4" />
          More filters{extraCount > 0 ? ` (${String(extraCount)})` : ''}
        </summary>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <ChoiceChips
            legend="Style"
            options={STYLE_OPTIONS}
            value={filters.style ?? ALL}
            onChange={(value) => {
              onChange({ ...filters, style: fromChip(value) });
            }}
          />
          <fieldset>
            <legend className="mb-2 font-medium">Colour</legend>
            <div className="flex flex-wrap gap-2">
              {[{ id: ALL, label: 'Any colour', hex: null } as const, ...COLORS].map((color) => (
                <label
                  key={color.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white px-3 text-sm font-medium has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:text-brand-800 has-focus-visible:ring-2 has-focus-visible:ring-brand-700"
                >
                  <input
                    type="radio"
                    name="closet-color-filter"
                    checked={(filters.color ?? ALL) === color.id}
                    onChange={() => {
                      onChange({ ...filters, color: fromChip(color.id) });
                    }}
                    className="sr-only"
                  />
                  {color.hex ? <ColorDot hex={color.hex} /> : null}
                  {color.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </details>
    </div>
  );
}
