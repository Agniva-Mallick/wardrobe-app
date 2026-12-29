import { lazy, type ComponentType } from 'react';

/**
 * `React.lazy` for a page with a NAMED export (the project convention; lazy wants `default`).
 * Each page becomes its own chunk, downloaded the first time it is opened.
 */
export function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
) {
  return lazy(async () => ({ default: (await load())[name] }));
}
