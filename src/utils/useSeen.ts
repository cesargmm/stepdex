import { NavigationContext } from '@react-navigation/native';
import { useCallback, useContext, useRef, useSyncExternalStore } from 'react';

/**
 * The value of a store for a screen, which only follows it while it is the one on top. The ones behind
 * stay as they were and catch up on coming back. Outside a screen it is always followed.
 * `get` has to give the same object until something changes.
 */
export function useSeen<T>(subscribe: (listener: () => void) => () => void, get: () => T): T {
  const navigation = useContext(NavigationContext);
  const last = useRef<{ value: T } | null>(null);
  const follow = useCallback(
    (listener: () => void) => {
      const stops = [subscribe(listener), navigation?.addListener('focus', listener)];
      return () => stops.forEach((stop) => stop?.());
    },
    [navigation, subscribe],
  );
  return useSyncExternalStore(follow, () => {
    if (last.current === null || !navigation || navigation.isFocused()) last.current = { value: get() };
    return last.current.value;
  });
}
