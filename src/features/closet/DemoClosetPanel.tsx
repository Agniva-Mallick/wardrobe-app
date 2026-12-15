import { FlaskConical } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DEMO_CLOSET_IDS, DEMO_CLOSETS, type DemoClosetId } from '@/engine/demo/closets';
import { useClearDemoItems, useItems, useLoadDemoCloset } from './api';

/**
 * "Load demo closet" / "Clear demo items" (PLAN.md change 9): ~30 ready-made, photo-less items so
 * suggestions can be tried before photographing real clothes. Shown on Profile and in the empty
 * closet.
 */
export function DemoClosetPanel({ className = '' }: { className?: string }) {
  const headingId = useId();
  const items = useItems();
  const load = useLoadDemoCloset();
  const clear = useClearDemoItems();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState<DemoClosetId | null>(null);

  const demoCount = items.data?.filter((item) => item.is_demo).length ?? 0;
  const error = load.error ?? clear.error;

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-2xl border border-stone-200 bg-white p-4 ${className}`}
    >
      <h2 id={headingId} className="flex items-center gap-2 font-semibold">
        <FlaskConical aria-hidden className="size-5 text-brand-600" />
        Demo closet
      </h2>

      {demoCount > 0 ? (
        <>
          <p className="mt-2 text-sm text-stone-600">
            {demoCount} demo {demoCount === 1 ? 'item is' : 'items are'} in your closet, marked
            “Demo”. Your own clothes are not touched when you clear them.
          </p>
          {confirming ? (
            <div
              role="group"
              aria-label="Confirm clearing"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3"
            >
              <p className="text-sm font-medium text-red-900">Remove all {demoCount} demo items?</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button
                  className="bg-red-700 hover:bg-red-800"
                  loading={clear.isPending}
                  onClick={() => {
                    clear.mutate(undefined, {
                      onSettled: () => {
                        setConfirming(false);
                      },
                    });
                  }}
                >
                  Remove
                </Button>
                <Button
                  variant="secondary"
                  disabled={clear.isPending}
                  onClick={() => {
                    setConfirming(false);
                  }}
                >
                  Keep them
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="secondary"
              fullWidth
              className="mt-3"
              onClick={() => {
                clear.reset();
                setConfirming(true);
              }}
            >
              Clear demo items
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-stone-600">
            Try suggestions with about 30 ready-made clothes (colour tiles, no photos). You can
            clear them any time.
          </p>
          <div className="mt-3 grid gap-2">
            {DEMO_CLOSET_IDS.map((id) => (
              <Button
                key={id}
                variant="secondary"
                fullWidth
                loading={load.isPending && loading === id}
                disabled={load.isPending}
                onClick={() => {
                  setLoading(id);
                  load.mutate(id);
                }}
              >
                Load {DEMO_CLOSETS[id].label.toLowerCase()} closet
              </Button>
            ))}
          </div>
        </>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          That didn’t work. Check your connection and try again.
        </p>
      ) : null}
    </section>
  );
}
