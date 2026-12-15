import type { ProcessedPhoto } from './processPhoto';

/** Messages between the page and photo.worker.ts. One job per worker at a time. */
export interface PhotoWorkerRequest {
  id: number;
  file: Blob;
}

export type PhotoWorkerResponse =
  | { id: number; ok: true; photo: ProcessedPhoto }
  /** The photo itself is unusable (not an image, too big): final, shown to the user. */
  | { id: number; ok: false; kind: 'photo-error'; message: string }
  /** This photo failed in the worker for another reason: try it on the main thread. */
  | { id: number; ok: false; kind: 'retry-main' }
  /** This browser can't process photos in a worker at all: stop using workers. */
  | { id: number; ok: false; kind: 'unsupported' };
