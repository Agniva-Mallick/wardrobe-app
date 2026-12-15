import { Lightbulb } from 'lucide-react';

/** How to photograph clothes so colour detection works (PLAN.md change 6). */
export function PhotoTip({ className = '' }: { className?: string }) {
  return (
    <div className={`flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ${className}`}>
      <Lightbulb aria-hidden className="size-5 shrink-0" />
      <p>
        For the best colours: lay it flat or hang it against a plain wall or bedsheet that contrasts
        with it (dark clothes on a light sheet, light on dark), in daylight, filling most of the
        photo.
      </p>
    </div>
  );
}
