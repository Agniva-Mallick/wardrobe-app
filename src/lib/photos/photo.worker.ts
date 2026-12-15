import type { PhotoWorkerRequest, PhotoWorkerResponse } from './photoWorkerProtocol';
import { PhotoError, processPhoto } from './processPhoto';

/**
 * Runs the photo pipeline off the main thread, so the tagging screen stays smooth while the
 * next photos are prepared. processPhoto() uses OffscreenCanvas when there's no `document`.
 */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<PhotoWorkerRequest>) => void) | null;
  postMessage: (message: PhotoWorkerResponse) => void;
};

function supported(): boolean {
  try {
    return (
      typeof createImageBitmap === 'function' &&
      typeof OffscreenCanvas !== 'undefined' &&
      new OffscreenCanvas(1, 1).getContext('2d') !== null
    );
  } catch {
    return false;
  }
}

async function handle({ id, file }: PhotoWorkerRequest) {
  if (!supported()) {
    scope.postMessage({ id, ok: false, kind: 'unsupported' });
    return;
  }
  try {
    scope.postMessage({ id, ok: true, photo: await processPhoto(file) });
  } catch (error) {
    scope.postMessage(
      error instanceof PhotoError
        ? { id, ok: false, kind: 'photo-error', message: error.message }
        : // e.g. createImageBitmap can't decode it and a worker has no <img> to fall back on
          { id, ok: false, kind: 'retry-main' },
    );
  }
}

scope.onmessage = (event) => {
  void handle(event.data);
};
