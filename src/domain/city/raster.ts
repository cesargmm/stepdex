import { Cell, CELL_RADIUS_M, cellAt, LatLon, Point, toLocal } from './hexGrid';
import type { Boundary, OsmElement } from './osm';

/** Straight pieces of an outline. Order and direction do not matter: filling counts crossings. */
export type Outline = Point[][];

const ROW_M = CELL_RADIUS_M * 1.5;
const STRETCH_M = 30;
const COLUMN_M = CELL_RADIUS_M * Math.sqrt(3);

export function outlineOf(element: OsmElement, origin: LatLon): Outline {
  const lines = element.geometry ? [element.geometry] : (element.members ?? []).map((member) => member.geometry ?? []);
  return lines
    .map((line) => line.filter((point): point is LatLon => point !== null).map((point) => toLocal(origin, point)))
    .filter((line) => line.length > 1);
}

export function outlineOfBoundary(boundary: Boundary, origin: LatLon): Outline {
  const rings = boundary.type === 'Polygon' ? boundary.coordinates : boundary.coordinates.flat();
  return rings.map((ring) => ring.map(([lon, lat]) => toLocal(origin, { lat, lon })));
}

/** Every cell whose centre is inside, row by row; holes come out by themselves. */
export function cellsInside(outline: Outline): Cell[] {
  const crossings = new Map<number, number[]>();
  for (const line of outline) {
    for (let i = 1; i < line.length; i += 1) {
      const [a, b] = line[i - 1].y < line[i].y ? [line[i - 1], line[i]] : [line[i], line[i - 1]];
      // Half open, so a corner exactly on a row counts once.
      for (let r = Math.ceil(a.y / ROW_M); r * ROW_M < b.y; r += 1) {
        const x = a.x + ((r * ROW_M - a.y) / (b.y - a.y)) * (b.x - a.x);
        const row = crossings.get(r);
        if (row) row.push(x);
        else crossings.set(r, [x]);
      }
    }
  }
  const cells: Cell[] = [];
  for (const [r, xs] of crossings) {
    xs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 2) {
      const last = Math.floor(xs[i] / COLUMN_M - r / 2);
      for (let q = Math.ceil(xs[i - 1] / COLUMN_M - r / 2); q <= last; q += 1) cells.push({ q: q + 0, r: r + 0 });
    }
  }
  return cells;
}

/** The cells a line runs through, with the metres it covers in each stretch; a cell comes once per stretch. */
export function stretchesAlong(outline: Outline): { cell: Cell; metres: number }[] {
  const stretches: { cell: Cell; metres: number }[] = [];
  for (const line of outline) {
    for (let i = 1; i < line.length; i += 1) {
      const [a, b] = [line[i - 1], line[i]];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(length / STRETCH_M));
      for (let s = 0.5; s < steps; s += 1) {
        stretches.push({ cell: cellAt({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps }), metres: length / steps });
      }
    }
  }
  return stretches;
}

export const cellsAlong = (outline: Outline): Cell[] => stretchesAlong(outline).map(({ cell }) => cell);

/** Middle and size of an outline's box: enough to place a small park and tell it from a flower bed. */
export function extentOf(outline: Outline): { centre: Point; area: number } {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const line of outline) {
    for (const { x, y } of line) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return { centre: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, area: (maxX - minX) * (maxY - minY) };
}
