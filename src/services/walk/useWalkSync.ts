import { useEffect } from 'react';
import { AppState } from 'react-native';

import { WalkTracker } from '../../../modules/walk-tracker';
import { onChanged } from '@/data/changes';

import { pushWorld, syncWalk } from './sync';

const CHECK_MS = 5_000;
/** Several changes in a row (a restored box, a drag) are told once. */
const SETTLE_MS = 300;

/** Keeps the app and the step service in step while the app is open. */
export function useWalkSync(): void {
  useEffect(() => {
    const open = () => {
      // Looking at the app is what the glyph and the notifications were asking for.
      WalkTracker?.clearAlerts();
      if (WalkTracker?.isEnabled() && !WalkTracker.getState().running) WalkTracker.start();
      WalkTracker?.readMissedSteps();
      syncWalk();
    };
    open();

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') open();
    });
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active' || !WalkTracker) return;
      WalkTracker.readMissedSteps();
      const { pendingSteps, pendingEncounters } = WalkTracker.getState();
      // The app is already in front: nobody has to be called over.
      if (pendingEncounters > 0) WalkTracker.glyphOff();
      if (pendingSteps > 0 || pendingEncounters > 0) syncWalk();
    }, CHECK_MS);
    let settling: ReturnType<typeof setTimeout> | undefined;
    const stopListening = onChanged(() => {
      clearTimeout(settling);
      settling = setTimeout(pushWorld, SETTLE_MS);
    });
    return () => {
      appState.remove();
      clearInterval(timer);
      clearTimeout(settling);
      stopListening();
    };
  }, []);
}
