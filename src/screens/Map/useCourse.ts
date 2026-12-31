import { useEffect, useRef, useState } from 'react';

import type { Point } from '@/domain/city/hexGrid';

/** Less than this is the satellites' own wandering. */
const MOVED_M = 3;
/** Without a new position for this long, the user has stopped. */
const STOPPED_MS = 5_000;
const FACING_SOUTH = 180;

/** Which way the user goes, in degrees from the north, and whether they are walking now. */
export function useCourse(at: Point | null): { course: number; walking: boolean } {
  const before = useRef<Point | null>(null);
  const [course, setCourse] = useState(FACING_SOUTH);
  const [walking, setWalking] = useState(false);
  const [x, y] = [at?.x, at?.y];
  useEffect(() => {
    if (x === undefined || y === undefined) return;
    const last = before.current;
    if (last && Math.hypot(x - last.x, y - last.y) < MOVED_M) return;
    before.current = { x, y };
    if (!last) return;
    setCourse((Math.atan2(x - last.x, y - last.y) * 180) / Math.PI);
    setWalking(true);
  }, [x, y]);
  // Each new position starts the wait again.
  useEffect(() => {
    if (!walking) return undefined;
    const timer = setTimeout(() => setWalking(false), STOPPED_MS);
    return () => clearTimeout(timer);
  }, [walking, x, y]);
  return { course, walking };
}
