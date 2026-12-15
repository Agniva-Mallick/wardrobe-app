import type { ReactNode } from 'react';
import { isWashableSlot, subcategoryLabel } from '@/domain/categories';
import { colorLabel } from '@/domain/colors';
import {
  fabricLabel,
  formalityLabel,
  patternLabel,
  styleFamilyLabel,
  warmthLabel,
} from '@/domain/itemAttributes';
import { occasionLabel } from '@/domain/occasions';
import type { Item } from '@/lib/supabase/types';
import { ColorDot } from './ColorDot';
import { formatDay } from './formatDay';

function plural(count: number, word: string): string {
  return `${String(count)} ${word}${count === 1 ? '' : 's'}`;
}

export function ItemFacts({ item }: { item: Item }) {
  const rows: [string, ReactNode][] = [
    ['Type', `${subcategoryLabel(item.subcategory)} · ${styleFamilyLabel(item.style_family)}`],
    [
      'Colours',
      <span key="colors" className="flex flex-wrap gap-x-3 gap-y-1">
        {item.colors.map((id, i) => (
          <span key={id} className="inline-flex items-center gap-1.5">
            <ColorDot hex={item.color_hex[i] ?? '#888888'} />
            {colorLabel(id)}
          </span>
        ))}
      </span>,
    ],
  ];
  if (item.pattern) rows.push(['Pattern', patternLabel(item.pattern)]);
  if (item.fabric) rows.push(['Fabric', fabricLabel(item.fabric)]);
  rows.push(['Dressy', formalityLabel(item.formality)], ['Warmth', warmthLabel(item.warmth)]);
  if (isWashableSlot(item.category)) {
    rows.push([
      'Wash',
      `After ${plural(item.wears_before_wash, 'wear')} (worn ${String(item.wears_since_wash)} since the last wash)`,
    ]);
  }
  rows.push([
    'Worn',
    item.wear_count === 0
      ? 'Not yet'
      : `${plural(item.wear_count, 'time')}${item.last_worn_on ? `, last on ${formatDay(item.last_worn_on)}` : ''}`,
  ]);
  if (item.occasion_tags.length > 0) {
    rows.push(['Good for', item.occasion_tags.map(occasionLabel).join(', ')]);
  }
  rows.push(['Added', formatDay(item.created_at)]);

  return (
    <dl className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
      {rows.map(([term, value]) => (
        <div key={term} className="flex gap-4 px-4 py-3 text-sm">
          <dt className="w-20 shrink-0 text-stone-500">{term}</dt>
          <dd className="min-w-0 flex-1">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
