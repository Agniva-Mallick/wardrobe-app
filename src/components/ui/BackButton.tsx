import { ChevronLeft } from 'lucide-react';
import { useGoBack } from '@/hooks/useGoBack';

export function BackButton({ fallback, label }: { fallback: string; label: string }) {
  const goBack = useGoBack(fallback);
  return (
    <button
      type="button"
      onClick={goBack}
      className="mb-2 -ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg pr-3 pl-1 text-sm font-medium text-stone-600 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-brand-700"
    >
      <ChevronLeft aria-hidden className="size-5" />
      {label}
    </button>
  );
}
