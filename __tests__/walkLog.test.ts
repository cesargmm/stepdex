import { parseWalkLog, summarizeWalkLog, WalkEvent } from '@/domain/walkLog';

const HOUR = 3_600_000;

const event = (hours: number, type: WalkEvent['type'], changes: Partial<WalkEvent> = {}): WalkEvent => ({
  t: hours * HOUR,
  type,
  battery: 100,
  charging: false,
  screenOn: false,
  steps: 0,
  gpsMs: 0,
  ...changes,
});

it('reads one event per line and skips a broken one', () => {
  const start = event(0, 'start');
  expect(parseWalkLog(`${JSON.stringify(start)}\n{"t":12,"ty\n\n`)).toEqual([start]);
  expect(parseWalkLog('')).toEqual([]);
});

it('gives zeros for an empty log', () => {
  expect(summarizeWalkLog([])).toEqual({
    activeMs: 0,
    batteryUsed: 0,
    steps: 0,
    gpsMs: 0,
    encounters: 0,
    restarts: 0,
    lastGlyph: null,
    lastError: null,
  });
});

it('counts battery only while running and off the charger', () => {
  const summary = summarizeWalkLog([
    event(0, 'start', { battery: 90, detail: 'app' }),
    event(2, 'battery', { battery: 87 }),
    event(3, 'battery', { battery: 95, charging: true }),
    event(4, 'battery', { battery: 94 }),
    event(5, 'stop', { battery: 92 }),
    // Paused overnight: neither the hours nor the battery are the app's.
    event(15, 'start', { battery: 70, detail: 'app' }),
    event(16, 'battery', { battery: 69, steps: 1200, gpsMs: 60_000 }),
  ]);
  expect(summary).toMatchObject({ activeMs: 4 * HOUR, batteryUsed: 3 + 2 + 1, steps: 1200, gpsMs: 60_000, restarts: 0 });
});

it('tells a restart by Android apart, and keeps the last answers', () => {
  const summary = summarizeWalkLog([
    event(0, 'start', { detail: 'app' }),
    event(1, 'glyph', { detail: 'zone A sent' }),
    event(5, 'start', { battery: 80, detail: 'system' }),
    event(6, 'encounter', { battery: 80 }),
    event(6, 'glyph', { battery: 80, detail: 'zone B sent' }),
  ]);
  expect(summary).toMatchObject({ restarts: 1, encounters: 1, lastGlyph: 'zone B sent', activeMs: 2 * HOUR, batteryUsed: 0 });
});
