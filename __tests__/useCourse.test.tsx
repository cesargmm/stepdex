import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';

import { useCourse } from '@/screens/Map/useCourse';

let now: ReturnType<typeof useCourse>;
function Probe({ at }: { at: { x: number; y: number } | null }) {
  now = useCourse(at);
  return null;
}

it('looks the way the user moves, and stops with them', async () => {
  jest.useFakeTimers();
  const root = createRoot();
  const go = (x: number, y: number) => act(async () => root.render(<Probe at={{ x, y }} />));
  await go(0, 0);
  expect(now).toEqual({ course: 180, walking: false });
  await go(1, 1); // only the satellites
  expect(now.walking).toBe(false);
  await go(20, 0);
  expect(now).toEqual({ course: 90, walking: true });
  await go(20, 20);
  expect(now.course).toBe(0);
  await act(async () => jest.advanceTimersByTime(5_000));
  expect(now).toEqual({ course: 0, walking: false });
  jest.useRealTimers();
});
