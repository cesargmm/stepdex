import { NavigationContext } from '@react-navigation/native';
import React, { act } from 'react';
import { createRoot } from 'test-renderer';

import { notifyChanged, useData } from '@/data/changes';

/** A screen that can be covered by another one. */
function screen() {
  let focused = true;
  const listeners = new Set<() => void>();
  return {
    navigation: { isFocused: () => focused, addListener: (_: string, listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)) } as never,
    cover: () => void (focused = false),
    uncover: () => {
      focused = true;
      listeners.forEach((listener) => listener());
    },
    listening: () => listeners.size,
  };
}

it('reads again only what is on screen, and the rest on coming back', async () => {
  const { navigation, cover, uncover, listening } = screen();
  let reads = 0;
  const Probe = () => <>{String(useData(() => (reads += 1), []))}</>;
  const root = createRoot();
  await act(async () => root.render(<NavigationContext.Provider value={navigation}><Probe /></NavigationContext.Provider>));
  expect(reads).toBe(1);
  await act(async () => notifyChanged());
  expect(reads).toBe(2);
  cover();
  await act(async () => (notifyChanged(), notifyChanged()));
  expect(reads).toBe(2);
  await act(async () => uncover());
  expect(reads).toBe(3);
  await act(async () => root.unmount());
  expect(listening()).toBe(0);
});

it('always follows what is outside the screens', async () => {
  let reads = 0;
  const Probe = () => <>{String(useData(() => (reads += 1), []))}</>;
  const root = createRoot();
  await act(async () => root.render(<Probe />));
  await act(async () => notifyChanged());
  expect(reads).toBe(2);
  await act(async () => root.unmount());
});
