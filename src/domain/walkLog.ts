/** One line of the step service's log (modules/walk-tracker, WalkStore.record). */
export interface WalkEvent {
  /** Epoch ms. */
  t: number;
  type: 'start' | 'stop' | 'sensor' | 'battery' | 'fix' | 'encounter' | 'trainer' | 'glyph' | 'error';
  battery: number | null;
  charging: boolean;
  screenOn: boolean;
  /** Steps since the log was cleared. */
  steps: number;
  /** Time the location has been on since the log was cleared. */
  gpsMs: number;
  detail?: string;
}

export interface WalkSummary {
  /** Time measured with the service running and the phone off the charger. */
  activeMs: number;
  /** Battery points the whole phone lost in that time, this app or not. */
  batteryUsed: number;
  steps: number;
  gpsMs: number;
  encounters: number;
  /** Times Android killed the service and started it again. */
  restarts: number;
  lastGlyph: string | null;
  lastError: string | null;
}

/** A line cut short by a crash is skipped; the rest still counts. */
export function parseWalkLog(text: string): WalkEvent[] {
  return text.split('\n').flatMap((line) => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line) as WalkEvent];
    } catch {
      return [];
    }
  });
}

export function summarizeWalkLog(events: readonly WalkEvent[]): WalkSummary {
  let activeMs = 0;
  let batteryUsed = 0;
  events.forEach((event, index) => {
    const previous = events[index - 1];
    // A `start` closes a stretch in which nothing was running.
    if (!previous || previous.type === 'stop' || event.type === 'start') return;
    if (previous.charging || event.charging) return;
    activeMs += Math.max(0, event.t - previous.t);
    if (previous.battery !== null && event.battery !== null) batteryUsed += Math.max(0, previous.battery - event.battery);
  });
  const last = events.at(-1);
  const lastDetail = (type: WalkEvent['type']) => events.findLast((event) => event.type === type)?.detail ?? null;
  return {
    activeMs,
    batteryUsed,
    steps: last?.steps ?? 0,
    gpsMs: last?.gpsMs ?? 0,
    encounters: events.filter(({ type }) => type === 'encounter').length,
    restarts: events.filter(({ type, detail }) => type === 'start' && detail === 'system').length,
    lastGlyph: lastDetail('glyph'),
    lastError: lastDetail('error'),
  };
}
