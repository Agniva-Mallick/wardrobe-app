/**
 * Runs async tasks first-in first-out, at most `concurrency` at a time. Bulk add uses it twice:
 * photo processing (2 at a time, so a phone never holds more than two decoded 12 MP photos)
 * and saving (2 uploads at a time, so a slow connection isn't flooded).
 */
export interface TaskQueue {
  push<T>(task: () => Promise<T>): Promise<T>;
  /** Drops tasks that haven't started yet; their promises reject with QueueClearedError. */
  clear(): void;
  /** Tasks queued or running. */
  readonly size: number;
}

export class QueueClearedError extends Error {
  override name = 'QueueClearedError';
}

interface Job {
  start: () => void;
  cancel: () => void;
}

export function createTaskQueue(concurrency: number): TaskQueue {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${String(concurrency)}`);
  }
  let running = 0;
  const waiting: Job[] = [];

  function startMore() {
    while (running < concurrency) {
      const job = waiting.shift();
      if (!job) return;
      running += 1;
      job.start();
    }
  }

  return {
    push<T>(task: () => Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push({
          start: () => {
            void (async () => {
              try {
                resolve(await task());
              } catch (error) {
                // A failed task must not stall the ones behind it.
                reject(error instanceof Error ? error : new Error(String(error)));
              } finally {
                running -= 1;
                startMore();
              }
            })();
          },
          cancel: () => {
            reject(new QueueClearedError('Task dropped: the queue was cleared'));
          },
        });
        startMore();
      });
    },
    clear() {
      for (const job of waiting.splice(0)) job.cancel();
    },
    get size() {
      return running + waiting.length;
    },
  };
}
