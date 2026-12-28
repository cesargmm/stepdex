/**
 * The city as hexagons 260 m across, in metres from its centre. The same arithmetic is in
 * modules/walk-tracker (HexGrid.kt), which places every step: both have the same test values.
 */
export const CELL_RADIUS_M = 150;

export interface LatLon {
  lat: number;
  lon: number;
}
export interface Cell {
  q: number;
  r: number;
}
export interface Point {
  x: number;
  y: number;
}

const METRES_PER_DEGREE = 111_320;
const SQRT3 = Math.sqrt(3);

export const NEIGHBOURS: readonly Cell[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export const cellKey = (q: number, r: number): string => `${q},${r}`;

/** Flat metres, good to well under a cell over a city. North is up: y grows to the north. */
export function toLocal(origin: LatLon, { lat, lon }: LatLon): Point {
  return {
    x: (lon - origin.lon) * METRES_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180),
    y: (lat - origin.lat) * METRES_PER_DEGREE,
  };
}

export function cellAt({ x, y }: Point): Cell {
  const q = ((SQRT3 / 3) * x - y / 3) / CELL_RADIUS_M;
  const r = ((2 / 3) * y) / CELL_RADIUS_M;
  const s = -q - r;
  let [rq, rr] = [Math.round(q), Math.round(r)];
  const rs = Math.round(s);
  const [dq, dr, ds] = [Math.abs(rq - q), Math.abs(rr - r), Math.abs(rs - s)];
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // No minus zero: it would make another key.
  return { q: rq + 0, r: rr + 0 };
}

export function cellCentre({ q, r }: Cell): Point {
  return { x: CELL_RADIUS_M * SQRT3 * (q + r / 2), y: CELL_RADIUS_M * 1.5 * r };
}

/** The six corners, from the top one clockwise, shrunk a little when `scale` is under 1. */
export function cellCorners(cell: Cell, scale = 1): Point[] {
  const { x, y } = cellCentre(cell);
  const size = CELL_RADIUS_M * scale;
  return Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI / 2 - (i * Math.PI) / 3;
    return { x: x + size * Math.cos(angle), y: y + size * Math.sin(angle) };
  });
}

export const cellDistance = (a: Cell, b: Cell): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

export function toLatLon(origin: LatLon, { x, y }: Point): LatLon {
  return {
    lat: origin.lat + y / METRES_PER_DEGREE,
    lon: origin.lon + x / (METRES_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180)),
  };
}
