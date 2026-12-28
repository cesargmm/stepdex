import { createContext, useContext } from 'react';

/**
 * Lets a list inside a scrolling screen stop the scroll while one of its items is being
 * dragged; on Android the native scroll view would otherwise take the gesture over.
 */
export const ScrollLockContext = createContext<(locked: boolean) => void>(() => {});

export function useScrollLock(): (locked: boolean) => void {
  return useContext(ScrollLockContext);
}
