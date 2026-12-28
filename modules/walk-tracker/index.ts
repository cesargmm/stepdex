import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type GlyphZone = 'A' | 'B' | 'C';

export interface WalkState {
  running: boolean;
  hasStepSensor: boolean;
  stepsToday: number;
  /** Where the last steps in the city were taken; null outside it or before the first position. */
  zone: string | null;
  /** Position in TERRAINS. */
  terrain: number | null;
  /** The hexagon of those steps, [q, r]. */
  cell: [number, number] | null;
  /** What the service has that the app has not taken yet. */
  pendingSteps: number;
  pendingEncounters: number;
  glyph: GlyphZone;
  /** Items come across on the map and not picked up yet; `here` in the hexagon of the last steps. */
  items: { id: string; q: number; r: number; zone: string; here: boolean }[];
  /** The user has switched off the notification of the service. */
  noticeHidden: boolean;
}

interface WalkTrackerModule {
  getState(): WalkState;
  /** False when the activity permission is missing. */
  start(): boolean;
  stop(): void;
  /** Whether it was left counting, even if Android has stopped it since. */
  isEnabled(): boolean;
  /** The game as the service needs it (src/services/walk/world.ts). */
  setWorld(json: string): void;
  /** What happened since the last time, as a JSON array of WalkBatch; the same until it is confirmed. */
  takeBatches(): string;
  confirmBatches(ids: string[]): void;
  /**
   * Asks Health Connect for today's steps from before counting began or while paused. They arrive as
   * one more batch: experience, without a place. Safe to call often; it only asks when it has to.
   */
  readMissedSteps(): void;
  /** Picks up what there is in the hexagon of the last steps. Its key, or null if there is nothing. */
  collect(): string | null;
  /** The phone's own screen to switch off the notification of the service: an app cannot do it by itself. */
  openNoticeSettings(): void;
  /** The user's Pokémon, for TrainDex to choose from (src/services/walk/roster.ts). */
  setRoster(json: string): void;
  /** EXP that TrainDex has given, as a JSON array of Gift; the same until it is confirmed. */
  takeGifts(): string;
  confirmGifts(ids: string[]): void;
  /** Forgets the world and what is pending; today's steps stay. */
  resetGame(): void;
  /** Turns the glyph off and clears the encounters from the shade. */
  clearAlerts(): void;
  setGlyph(zone: GlyphZone): void;
  lightGlyph(): void;
  glyphOff(): void;
  /** What a new species does, after a delay that leaves time to lock the phone. */
  testEncounter(delayMs: number): void;
  /** The measurements, one JSON object per line. */
  readLog(): string;
  clearLog(): void;
}

/** Null where the module is not compiled in: Expo Go and tests. */
export const WalkTracker: WalkTrackerModule | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<WalkTrackerModule>('WalkTracker') : null;
