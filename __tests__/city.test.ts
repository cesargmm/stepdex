import { leaderOf } from '@/domain/battle/gyms';
import { buildCity } from '@/domain/city/buildCity';
import { cellCentre, cellKey } from '@/domain/city/hexGrid';
import { mapFeatures } from '@/domain/city/mapFeatures';
import { searchArea } from '@/domain/city/osm';
import { nearestToDo, wayTo } from '@/domain/city/wayfinding';
import { encounterTables, nextTier } from '@/domain/game/encounters';
import { allSpecies, STARTERS } from '@/domain/pokedex';

import { buildTown, LIMITS, ORIGIN, sight, TOWN, WORDS } from '../test/city';

const town = buildTown();

describe('a city', () => {
  it('has its neighbourhoods, its terrain and no cell twice', () => {
    expect(town.zones.map(({ name }) => name)).toEqual(['Centro', 'Lago', 'Parque']);
    expect(new Set(town.cells.map(({ terrain }) => terrain))).toEqual(new Set(['residential', 'park', 'water', 'industrial']));
    expect(new Set(town.cells.map(({ q, r }) => cellKey(q, r))).size).toBe(town.cells.length);
    expect(town.cells.every(({ zone }) => zone >= 0 && zone < 3)).toBe(true);
  });

  it('gives every species that starts a line somewhere to live', () => {
    const living = new Set(town.habitats.map((habitat) => habitat.species));
    expect(allSpecies().filter((s) => s.from === null && !s.legendary && !living.has(s.id))).toEqual([]);
    const places = new Set(town.cells.map(({ zone, terrain }) => `${zone}:${terrain}`));
    expect(town.habitats.every(({ zone, terrain }) => places.has(`${zone}:${terrain}`))).toBe(true);
  });

  it('keeps each starter to one zone', () => {
    for (const id of STARTERS) expect(new Set(town.habitats.filter((h) => h.species === id).map((h) => h.zone)).size).toBe(1);
  });

  it('puts every legendary and eight gyms of one generation on cells of the city', () => {
    const cells = new Map(town.cells.map((cell) => [cellKey(cell.q, cell.r), cell.zone]));
    expect(town.landmarks).toHaveLength(21);
    expect(town.gyms).toHaveLength(8);
    for (const { q, r, zone } of [...town.landmarks, ...town.gyms]) expect(cells.get(cellKey(q, r))).toBe(zone);
    expect(new Set(town.gyms.map(({ leader }) => leaderOf(leader)?.generation)).size).toBe(1);
    expect(new Set(town.gyms.map(({ q, r }) => cellKey(q, r))).size).toBe(8);
  });

  it('spreads the legendaries over its zones, however famous the centre is', () => {
    const sights = Array.from({ length: 30 }, (_, i) => sight(`Torre ${i}`, -600 + (i % 6) * 240, -600 + Math.floor(i / 6) * 240));
    const { landmarks } = buildTown(sights);
    const inZone = [0, 1, 2].map((zone) => landmarks.filter((landmark) => landmark.zone === zone).length);
    expect(Math.min(...inZone)).toBeGreaterThan(0);
    const spots = [...new Map(landmarks.map((l) => [cellKey(l.q, l.r), l])).values()];
    expect(spots.length).toBeGreaterThan(10);
  });

  it('has a centre around its best-known sights, wherever the map says the centre is', () => {
    // As in Burgos: a neighbourhood at the given centre, and the cathedral further away, near no name.
    const elements = TOWN.map((one) => (one.tags?.name === 'Centro' ? { ...one, tags: { place: 'suburb', name: 'Vadillos' } } : one)).filter((one) => one.tags?.name !== 'Torre');
    const sights = [sight('Catedral', 0, -900), sight('Arco', 150, -850)].map((one) => ({ ...one, tags: { ...one.tags, 'name:en': 'x', 'name:fr': 'x' } }));
    const city = buildCity([...elements, ...sights], LIMITS, ORIGIN, 1, WORDS);
    const cathedral = city.cells.find(({ q, r }) => Math.hypot(cellCentre({ q, r }).x, cellCentre({ q, r }).y + 900) < 150);
    expect(city.zones[cathedral?.zone ?? -1]?.name).toBe('Centro');
    expect(city.zones.map(({ name }) => name)).toContain('Vadillos');
  });

  it('is the same every time', () => {
    expect(buildTown()).toEqual(town);
  });

  it('asks for the map no further than a long walk from the centre', () => {
    const box = searchArea({ lat: 40, lon: -3 }, { south: 39, west: -4, north: 40.05, east: -2 });
    expect(box.north).toBe(40.05);
    expect(box.south).toBeCloseTo(39.9012, 3);
  });
});

describe('what appears', () => {
  it('brings evolved Pokémon as the zone is discovered', () => {
    const species = (explored: number) => new Set(Object.values(encounterTables(town.habitats, [explored, explored, explored])).flat().map(([id]) => id));
    expect([0, 0.3, 0.6, 0.9].map((share) => [species(share).has(17), species(share).has(18)])).toEqual([
      [false, false],
      [false, false],
      [true, false],
      [true, true],
    ]);
    expect([0, 0.25, 0.9].map(nextTier)).toEqual([0.25, 0.5, null]);
  });
});

const mapCells = town.cells.map((cell, i) => ({ ...cell, visitedAt: i === 0 ? 1 : null, closed: i === 1 }));

it('draws every cell, the lines between zones and one name for each', () => {
  const { cells, borders, labels } = mapFeatures({ lat: 40, lon: -3 }, mapCells);
  // Walking one of them only paints that one again.
  const walked = mapFeatures({ lat: 40, lon: -3 }, mapCells.map((cell, i) => (i === 0 ? { ...cell, visitedAt: cell.visitedAt === null ? 1 : null } : cell)));
  expect(walked.borders).toBe(borders);
  expect(walked.cells.features.filter((feature, i) => feature !== cells.features[i])).toHaveLength(1);
  expect(cells.features).toHaveLength(town.cells.length);
  expect(cells.features.slice(0, 3).map(({ properties }) => properties.state)).toEqual(['done', 'closed', 'todo']);
  expect(labels.features.map(({ properties }) => properties.zone).sort()).toEqual([0, 1, 2]);
  // Each border is one side of a hexagon, 150 m long, and no side is drawn twice.
  const sides = borders.features[0].geometry.coordinates;
  const degree = 111_320;
  for (const [[lon1, lat1], [lon2, lat2]] of sides) {
    expect(Math.abs(Math.hypot((lon2 - lon1) * degree * Math.cos((40 * Math.PI) / 180), (lat2 - lat1) * degree) - 150)).toBeLessThan(2);
  }
  const middles = sides.map(([a, b]) => `${((a[0] + b[0]) / 2).toFixed(6)},${((a[1] + b[1]) / 2).toFixed(6)}`);
  expect(new Set(middles).size).toBe(sides.length);
});

it('points the way to what is left', () => {
  const north = wayTo({ x: 0, y: 0 }, { q: -1, r: 2 });
  expect([Math.round(north.metres), Math.round(north.bearing) % 360]).toEqual([450, 0]);
  expect(Math.round(wayTo({ x: 0, y: 0 }, { q: 1, r: 0 }).bearing)).toBe(90);
  // Neither the walked one nor the closed one, even standing on them.
  const nearest = nearestToDo(cellCentre(mapCells[0]), mapCells);
  expect(nearest && (nearest.visitedAt !== null || nearest.closed)).toBe(false);
  expect(nearestToDo({ x: 0, y: 0 }, mapCells.map((cell) => ({ ...cell, visitedAt: 1 })))).toBeNull();
});
