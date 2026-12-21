import { Button } from '@/components/ui/Button';

interface SkippedOutfitProps {
  headingId: string;
  title: string;
  onUndo: () => void;
}

/** A skipped suggestion folds down to one line, with Undo. */
export function SkippedOutfit({ headingId, title, onUndo }: SkippedOutfitProps) {
  return (
    <article
      aria-labelledby={headingId}
      className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-stone-300 px-4 py-2"
    >
      <h2 id={headingId} className="text-sm text-stone-500">
        {title} skipped
      </h2>
      <Button variant="ghost" size="sm" onClick={onUndo}>
        Undo
      </Button>
    </article>
  );
}
