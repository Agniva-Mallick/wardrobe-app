import { describe, expect, it } from 'vitest';
import { createTaskQueue, QueueClearedError } from './taskQueue';

/** A task we finish by hand, to control timing exactly. */
function deferred<T = string>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createTaskQueue', () => {
  it('runs at most `concurrency` tasks at once, in the order they were added', async () => {
    const queue = createTaskQueue(2);
    const tasks = [deferred(), deferred(), deferred(), deferred()];
    const started: number[] = [];
    const results = tasks.map((task, i) =>
      queue.push(() => {
        started.push(i);
        return task.promise;
      }),
    );

    await flush();
    expect(started).toEqual([0, 1]);
    expect(queue.size).toBe(4);

    tasks[1]?.resolve('b'); // the second finishes first: the third may start
    await flush();
    expect(started).toEqual([0, 1, 2]);

    tasks[0]?.resolve('a');
    tasks[2]?.resolve('c');
    tasks[3]?.resolve('d');
    expect(await Promise.all(results)).toEqual(['a', 'b', 'c', 'd']);
    expect(queue.size).toBe(0);
  });

  it('keeps going after a task fails, and passes the failure to its caller', async () => {
    const queue = createTaskQueue(1);
    const failing = queue.push(() => Promise.reject(new Error('decode failed')));
    const next = queue.push(() => Promise.resolve('ok'));
    await expect(failing).rejects.toThrow('decode failed');
    expect(await next).toBe('ok');
  });

  it('treats a task that throws synchronously like a rejected one', async () => {
    const queue = createTaskQueue(1);
    const thrown = queue.push(() => {
      throw new Error('boom');
    });
    await expect(thrown).rejects.toThrow('boom');
    expect(await queue.push(() => Promise.resolve(1))).toBe(1);
  });

  it('clear() drops waiting tasks but lets running ones finish', async () => {
    const queue = createTaskQueue(1);
    const running = deferred();
    const first = queue.push(() => running.promise);
    let secondStarted = false;
    const second = queue.push(() => {
      secondStarted = true;
      return Promise.resolve('never');
    });
    await flush();

    queue.clear();
    await expect(second).rejects.toBeInstanceOf(QueueClearedError);
    running.resolve('done');
    expect(await first).toBe('done');
    await flush();
    expect(secondStarted).toBe(false);
  });

  it('rejects a nonsense concurrency', () => {
    expect(() => createTaskQueue(0)).toThrow(RangeError);
    expect(() => createTaskQueue(1.5)).toThrow(RangeError);
  });
});
