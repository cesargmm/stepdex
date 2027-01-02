import { AppState } from 'react-native';

import { useSeen } from '@/utils/useSeen';

import { WalkState, WalkTracker } from '../../../modules/walk-tracker';

import { checkWalkPermissions, WalkPermissions } from './permissions';

const REFRESH_MS = 2_000;

export interface Walk {
  state: WalkState;
  permissions: WalkPermissions;
}

/** One for all the screens, and another object only when something in it is different. */
let walk: Walk | null = null;
let written = '';
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function refresh(): void {
  if (!WalkTracker) return;
  const state = WalkTracker.getState();
  void checkWalkPermissions().then((permissions) => {
    const text = JSON.stringify([state, permissions]);
    if (text === written) return;
    written = text;
    walk = { state, permissions };
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  refresh();
  timer ??= setInterval(() => {
    if (AppState.currentState === 'active') refresh();
  }, REFRESH_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    clearInterval(timer);
    timer = undefined;
  };
}

/** What the step service knows, read again every couple of seconds while the app is on screen. Null without the service. */
export const useWalk = (): { walk: Walk | null; refresh: () => void } => ({ walk: useSeen(subscribe, () => walk), refresh });
