import { cellAt, cellCentre, cellDistance, toLocal } from '@/domain/city/hexGrid';

const ORIGIN = { lat: 41.65, lon: -0.88 };

// The same values as WalkEngineTest.kt: the step service places every step with its own copy.
it.each([
  [41.65, -0.88, 0, 0],
  [41.6541, -0.8737, 1, 2],
  [41.66, -0.9, -9, 5],
  [41.62, -0.86, 14, -15],
])('puts %d, %d in cell %d, %d', (lat, lon, q, r) => {
  expect(cellAt(toLocal(ORIGIN, { lat, lon }))).toEqual({ q, r });
});

it('finds each cell at its own centre', () => {
  for (let q = -5; q <= 5; q += 1) for (let r = -5; r <= 5; r += 1) expect(cellAt(cellCentre({ q, r }))).toEqual({ q, r });
});

it('counts the cells between two', () => {
  expect(cellDistance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3);
});
