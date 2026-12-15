import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { isOccasionId, OCCASIONS, type Occasion, type OccasionId } from '@/domain/occasions';

const GROUP_LABELS: Record<Occasion['group'], string> = {
  everyday: 'Everyday',
  social: 'Going out',
  family: 'Family',
  wedding: 'Wedding',
  festival: 'Festivals',
};

const GROUPS = Object.entries(GROUP_LABELS).map(([group, label]) => ({
  label,
  occasions: OCCASIONS.filter((occasion) => occasion.group === group),
}));

interface OccasionSelectProps {
  value: OccasionId;
  onChange: (occasion: OccasionId) => void;
  label?: string;
}

/**
 * A native <select>: 21 occasions don't fit in a row of chips, and on a phone the native picker
 * is large, scrollable, grouped and familiar.
 */
export function OccasionSelect({ value, onChange, label = 'Dressing for' }: OccasionSelectProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-stone-600">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => {
            if (isOccasionId(event.target.value)) onChange(event.target.value);
          }}
          className="min-h-12 w-full appearance-none rounded-xl border border-stone-300 bg-white pr-10 pl-4 text-base font-semibold outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
        >
          {GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.occasions.map((occasion) => (
                <option key={occasion.id} value={occasion.id}>
                  {occasion.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-stone-500"
        />
      </div>
    </div>
  );
}
