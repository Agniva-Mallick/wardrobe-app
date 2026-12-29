/** While a page's code downloads (first visit only; the service worker caches it after). */
export function PageLoading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-stone-200" />
      <div className="h-40 animate-pulse rounded-2xl bg-stone-200" />
      <div className="h-40 animate-pulse rounded-2xl bg-stone-200" />
    </div>
  );
}
