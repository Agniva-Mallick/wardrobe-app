import { describe, expect, it, vi } from 'vitest';
import { createPhotoProcessor, ProcessorDisposedError, type WorkerLike } from './photoProcessor';
import type { PhotoWorkerRequest, PhotoWorkerResponse } from './photoWorkerProtocol';
import { PhotoError, type ProcessedPhoto } from './processPhoto';

function photo(label: string): ProcessedPhoto {
  const blob = new Blob([label], { type: 'image/webp' });
  return {
    full: { blob, width: 800, height: 600 },
    thumb: { blob, width: 256, height: 192 },
    colors: [],
    originalBytes: label.length,
  };
}

type Reply = (request: PhotoWorkerRequest) => PhotoWorkerResponse | 'crash' | 'hang';

/** A fake Worker that answers each request with `reply` (asynchronously, like a real one). */
class FakeWorker implements WorkerLike {
  static created: FakeWorker[] = [];
  busy = 0;
  maxBusy = 0;
  terminated = false;
  private messageListeners = new Set<(event: MessageEvent<PhotoWorkerResponse>) => void>();
  private errorListeners = new Set<(event: Event) => void>();

  private reply: Reply;

  constructor(reply: Reply) {
    this.reply = reply;
    FakeWorker.created.push(this);
  }

  postMessage(request: PhotoWorkerRequest) {
    this.busy += 1;
    this.maxBusy = Math.max(this.maxBusy, this.busy);
    setTimeout(() => {
      this.busy -= 1;
      const response = this.reply(request);
      if (response === 'hang') return;
      if (response === 'crash') {
        for (const listener of [...this.errorListeners]) listener(new Event('error'));
        return;
      }
      const event = new MessageEvent('message', { data: response });
      for (const listener of [...this.messageListeners]) listener(event);
    }, 5);
  }
  addEventListener(type: 'message' | 'error', listener: never) {
    (type === 'message' ? this.messageListeners : this.errorListeners).add(listener);
  }
  removeEventListener(type: 'message' | 'error', listener: never) {
    (type === 'message' ? this.messageListeners : this.errorListeners).delete(listener);
  }
  terminate() {
    this.terminated = true;
  }
}

function setup(reply: Reply) {
  FakeWorker.created = [];
  const mainThread = vi.fn((file: Blob) => Promise.resolve(photo(`main:${String(file.size)}`)));
  const processor = createPhotoProcessor({
    concurrency: 2,
    createWorker: () => new FakeWorker(reply),
    processOnMainThread: mainThread,
  });
  return { processor, mainThread };
}

const file = (size: number) => new Blob(['x'.repeat(size)], { type: 'image/jpeg' });
const ok: Reply = ({ id, file: f }) => ({ id, ok: true, photo: photo(`worker:${String(f.size)}`) });

describe('createPhotoProcessor', () => {
  it('processes in at most 2 workers, one photo per worker at a time, results in order', async () => {
    const { processor, mainThread } = setup(ok);
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => processor.process(file(n))));

    expect(await Promise.all(results.map((r) => r.full.blob.text()))).toEqual([
      'worker:1',
      'worker:2',
      'worker:3',
      'worker:4',
      'worker:5',
    ]);
    expect(FakeWorker.created).toHaveLength(2); // reused, not one per photo
    expect(FakeWorker.created.every((w) => w.maxBusy === 1)).toBe(true);
    expect(mainThread).not.toHaveBeenCalled();
  });

  it('passes a PhotoError from the worker straight to the caller (no retry)', async () => {
    const { processor, mainThread } = setup(({ id }) => ({
      id,
      ok: false,
      kind: 'photo-error',
      message: 'That file isn’t a photo.',
    }));
    await expect(processor.process(file(1))).rejects.toEqual(
      new PhotoError('That file isn’t a photo.'),
    );
    expect(mainThread).not.toHaveBeenCalled();
  });

  it('retries one photo on the main thread when the worker cannot decode it', async () => {
    const { processor, mainThread } = setup((request) =>
      request.file.size === 2 ? { id: request.id, ok: false, kind: 'retry-main' } : ok(request),
    );
    const results = await Promise.all([1, 2, 3].map((n) => processor.process(file(n))));
    expect(await Promise.all(results.map((r) => r.full.blob.text()))).toEqual([
      'worker:1',
      'main:2',
      'worker:3', // workers are still used afterwards
    ]);
    expect(mainThread).toHaveBeenCalledOnce();
  });

  it('stops using workers for good when they are unsupported or crash', async () => {
    for (const reply of [
      ({ id }: PhotoWorkerRequest) => ({ id, ok: false, kind: 'unsupported' }) as const,
      () => 'crash' as const,
    ]) {
      const { processor, mainThread } = setup(reply);
      const first = await processor.process(file(1));
      const second = await processor.process(file(2));
      expect(await first.full.blob.text()).toBe('main:1');
      expect(await second.full.blob.text()).toBe('main:2');
      expect(mainThread).toHaveBeenCalledTimes(2);
      expect(FakeWorker.created).toHaveLength(1); // never asked again
      expect(FakeWorker.created[0]?.terminated).toBe(true);
    }
  });

  it('uses the main thread when there are no workers at all', async () => {
    const mainThread = vi.fn(() => Promise.resolve(photo('main')));
    const processor = createPhotoProcessor({ createWorker: null, processOnMainThread: mainThread });
    await processor.process(file(1));
    expect(mainThread).toHaveBeenCalledOnce();
  });

  it('dispose() rejects running and queued photos and stops the workers', async () => {
    const { processor, mainThread } = setup(() => 'hang');
    const jobs = [1, 2, 3].map((n) => processor.process(file(n)));
    await new Promise((resolve) => setTimeout(resolve, 0));

    processor.dispose();
    for (const job of jobs) await expect(job).rejects.toBeTruthy();
    await expect(jobs[0]).rejects.toBeInstanceOf(ProcessorDisposedError);
    expect(FakeWorker.created.every((w) => w.terminated)).toBe(true);
    expect(mainThread).not.toHaveBeenCalled();
  });
});
