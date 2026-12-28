import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { WalkState, WalkTracker } from '../../../modules/walk-tracker';

import { checkWalkPermissions, WalkPermissions } from './permissions';

const REFRESH_MS = 2_000;

export interface Walk {
  state: WalkState;
  permissions: WalkPermissions;
}

/** What the step service knows, read again every couple of seconds while the app is on screen. Null without the service. */
export function useWalk(): { walk: Walk | null; refresh: () => void } {
  const [walk, setWalk] = useState<Walk | null>(null);

  const refresh = useCallback(() => {
    if (!WalkTracker) return;
    const state = WalkTracker.getState();
    void checkWalkPermissions().then((permissions) => setWalk({ state, permissions }));
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { walk, refresh };
}
