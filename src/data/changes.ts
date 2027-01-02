import { useMemo } from 'react';

import { useSeen } from '@/utils/useSeen';

/**
 * One signal for "the notes changed". Repositories raise it after writing; screens read through
 * `useData` and so always show what is stored, with no copy of it to keep in step. SQLite here is
 * local and synchronous, so reading again is cheaper than tracking what changed.
 */
let version = 0;
const listeners = new Set<() => void>();

export function notifyChanged(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

export function onChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The result of `read`, refreshed whenever the notes or one of `deps` change. A screen behind another waits until it is seen again. */
export function useData<T>(read: () => T, deps: readonly unknown[]): T {
  const current = useSeen(onChanged, () => version);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(read, [current, ...deps]);
}
