import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/** Shown by the error boundary: a crashed page or a page that couldn't be downloaded. */
export function PageError() {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 px-6 py-16 text-center">
      <h1 className="text-xl font-semibold">This page couldn&apos;t open</h1>
      <p className="max-w-xs text-sm text-stone-600">
        Check your connection. If the app was just updated, reloading fetches the new version.
      </p>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        <RotateCw aria-hidden className="size-5" />
        Reload
      </Button>
    </div>
  );
}
