import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Shown when a new deploy has been downloaded by the service worker. The user picks
 * when to reload, so an update never interrupts them mid-task.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-stone-900 px-4 py-3 text-sm text-white shadow-lg"
    >
      <span className="flex-1">A new version is available.</span>
      <button
        type="button"
        className="rounded-lg px-3 py-2 text-stone-300 hover:text-white"
        onClick={() => {
          setNeedRefresh(false);
        }}
      >
        Later
      </button>
      <button
        type="button"
        className="rounded-lg bg-white px-3 py-2 font-semibold text-stone-900"
        onClick={() => {
          void updateServiceWorker();
        }}
      >
        Reload
      </button>
    </div>
  );
}
