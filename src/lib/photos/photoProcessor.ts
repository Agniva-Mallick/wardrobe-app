import { createTaskQueue } from '@/lib/taskQueue';
import type { PhotoWorkerRequest, PhotoWorkerResponse } from './photoWorkerProtocol';
import { PhotoError, processPhoto, type ProcessedPhoto } from './processPhoto';

/** The parts of a Worker the pool uses (a fake in tests). */
export interface WorkerLike {
  postMessage(message: PhotoWorkerRequest): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<PhotoWorkerResponse>) => void,
  ): void;
  addEventListener(type: 'error', listener: (event: Event) => void): void;
  removeEventListener(
    type: 'message',
    listener: (event: MessageEvent<PhotoWorkerResponse>) => void,
  ): void;
  removeEventListener(type: 'error', listener: (event: Event) => void): void;
  terminate(): void;
}

export interface PhotoProcessor {
  /** Queued: at most `concurrency` photos are processed at once, in the order added. */
  process(file: Blob): Promise<ProcessedPhoto>;
  /** Drops queued photos and stops the workers (leaving the bulk-add screen). */
  dispose(): void;
}

export class ProcessorDisposedError extends Error {
  override name = 'ProcessorDisposedError';
}

/** The worker can't be used for this job (or at all): process on the main thread instead. */
class UseMainThread extends Error {
  readonly workersUnusable: boolean;

  constructor(workersUnusable: boolean) {
    super('use the main thread');
    this.workersUnusable = workersUnusable;
  }
}

interface Options {
  concurrency?: number;
  /** null when workers aren't available (old browsers, tests). */
  createWorker?: (() => WorkerLike) | null;
  processOnMainThread?: (file: Blob) => Promise<ProcessedPhoto>;
}

function defaultCreateWorker(): (() => WorkerLike) | null {
  if (typeof Worker === 'undefined') return null;
  return () => new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' });
}

/**
 * Photo processing for bulk add: a small pool of Web Workers (one job each), falling back to
 * the main thread per photo when a worker can't decode it, or for good when workers don't work
 * in this browser (e.g. no OffscreenCanvas). Same result either way: processPhoto().
 */
export function createPhotoProcessor({
  concurrency = 2,
  createWorker = defaultCreateWorker(),
  processOnMainThread = processPhoto,
}: Options = {}): PhotoProcessor {
  const queue = createTaskQueue(concurrency);
  const idle: WorkerLike[] = [];
  const all: WorkerLike[] = [];
  /** Rejects the photos being processed right now (used by dispose). */
  const inFlight = new Set<() => void>();
  let workersUsable = createWorker !== null;
  let disposed = false;
  // A function, not the variable: dispose() can run during an `await`, and TypeScript would
  // otherwise assume the value checked before the await still holds after it.
  const isDisposed = () => disposed;
  let nextId = 1;

  function takeWorker(): WorkerLike {
    const worker = idle.pop();
    if (worker) return worker;
    if (!createWorker) throw new UseMainThread(true);
    const created = createWorker();
    all.push(created);
    return created;
  }

  function runInWorker(file: Blob): Promise<ProcessedPhoto> {
    let worker: WorkerLike;
    try {
      worker = takeWorker();
    } catch {
      return Promise.reject(new UseMainThread(true));
    }
    const id = nextId++;
    return new Promise<ProcessedPhoto>((resolve, reject) => {
      const cancel = () => {
        done(false);
        reject(new ProcessorDisposedError('Photo processor was disposed'));
      };
      const done = (keepWorker: boolean) => {
        inFlight.delete(cancel);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        if (keepWorker && !isDisposed()) idle.push(worker);
        else worker.terminate();
      };
      const onMessage = (event: MessageEvent<PhotoWorkerResponse>) => {
        const response = event.data;
        if (response.id !== id) return;
        if (response.ok) {
          done(true);
          resolve(response.photo);
        } else if (response.kind === 'photo-error') {
          done(true);
          reject(new PhotoError(response.message));
        } else {
          done(response.kind === 'retry-main');
          reject(new UseMainThread(response.kind === 'unsupported'));
        }
      };
      // The worker script itself failed (didn't load, crashed): don't trust workers again.
      const onError = (event: Event) => {
        event.preventDefault();
        done(false);
        reject(new UseMainThread(true));
      };
      inFlight.add(cancel);
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ id, file });
    });
  }

  return {
    process(file) {
      return queue.push(async () => {
        if (isDisposed()) throw new ProcessorDisposedError('Photo processor was disposed');
        if (workersUsable) {
          try {
            return await runInWorker(file);
          } catch (error) {
            if (!(error instanceof UseMainThread)) throw error;
            if (error.workersUnusable) workersUsable = false;
          }
        }
        if (isDisposed()) throw new ProcessorDisposedError('Photo processor was disposed');
        return processOnMainThread(file);
      });
    },
    dispose() {
      disposed = true;
      queue.clear();
      for (const cancel of [...inFlight]) cancel();
      for (const worker of all.splice(0)) worker.terminate();
      idle.length = 0;
    },
  };
}
