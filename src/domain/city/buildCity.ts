import { GYMS_PER_CITY, leadersFor } from '@/domain/battle/gyms';
import { allSpecies, STARTERS } from '@/domain/pokedex';
import { Random, seededRandom, shuffled } from '@/domain/random';

import { Cell, cellAt, cellCentre, cellDistance, cellKey, LatLon, NEIGHBOURS, Point, toLocal } from './hexGrid';
import { spreadSpecies, Habitat } from './habitats';
import type { Boundary, OsmElement } from './osm';
import { cellsAlong, cellsInside, extentOf, Outline, outlineOf, outlineOfBoundary, stretchesAlong } from './raster';
import type { Terrain } from './terrain';

/** Goes up when maps are made another way, so that the app offers to update the ones it has. */
export const MAP_VERSION = 2;

export interface CityCell extends Cell {
  /** Position in `zones`. */
  zone: number;
  terrain: Terrain;
}
export interface CityLandmark extends Cell {
  name: string;
  zone: number;
  /** The legendary that waits there until all of the zone has been explored. */
  species: number;
}
export interface CityGym extends Cell {
  zone: number;
  /** Key of its leader (gyms.ts). */
  leader: string;
}
export interface CityMap {
  zones: { name: string }[];
  cells: CityCell[];
  landmarks: CityLandmark[];
  gyms: CityGym[];
  habitats: Habitat[];
}

/** Words for a place whose neighbourhoods are not on the map. */
export interface ZoneWords {
  centre: string;
  north: string;
  south: string;
  east: string;
  west: string;
}

interface Layer {
  terrain: Terrain;
  matches: (tags: Record<string, string>) => boolean;
  /** Smaller ones than this (the box around them, in m²) are ignored. */
  minArea: number;
}

const has = (key: string, ...values: string[]) => (tags: Record<string, string>) => values.includes(tags[key]);
const any = (...tests: ((tags: Record<string, string>) => boolean)[]) => (tags: Record<string, string>) => tests.some((test) => test(tags));

/** From the most ordinary to the most particular: a later one paints over the earlier ones. */
const LAYERS: readonly Layer[] = [
  { terrain: 'residential', matches: has('landuse', 'residential'), minArea: 5_000 },
  { terrain: 'forest', matches: any(has('landuse', 'forest'), has('natural', 'wood')), minArea: 40_000 },
  { terrain: 'industrial', matches: has('landuse', 'industrial', 'railway', 'port'), minArea: 20_000 },
  { terrain: 'commercial', matches: has('landuse', 'commercial', 'retail'), minArea: 10_000 },
  { terrain: 'park', matches: has('leisure', 'park', 'golf_course'), minArea: 15_000 },
  { terrain: 'mountain', matches: any(has('landuse', 'quarry'), has('natural', 'bare_rock', 'heath')), minArea: 10_000 },
  { terrain: 'culture', matches: any(has('amenity', 'university', 'hospital'), has('landuse', 'education')), minArea: 15_000 },
  { terrain: 'sports', matches: has('leisure', 'stadium', 'sports_centre'), minArea: 15_000 },
  { terrain: 'cemetery', matches: has('landuse', 'cemetery'), minArea: 3_000 },
  { terrain: 'water', matches: has('natural', 'water', 'beach', 'sand', 'wetland'), minArea: 8_000 },
];

/** What makes a cell part of the town. The rest counts only next to it. */
const URBAN: ReadonlySet<Terrain> = new Set(['residential', 'commercial', 'industrial', 'culture']);
/** How far from the last house the walk goes on, in cells. */
const OUTSKIRTS = 3;
/** Separate hamlets smaller than this, or than this share of the town itself, are left out. */
const MIN_CLUSTER = 10;
const MIN_CLUSTER_SHARE = 0.04;
const MIN_ZONE_CELLS = 12;
const MAX_ZONES = 80;
/** With fewer names than this the city is split by compass. */
const MIN_NAMED_ZONES = 3;
const LEGENDARIES = allSpecies().filter((s) => s.legendary).map((s) => s.id);
/** A way has to cover this much of a cell for it to count as somewhere one can walk. */
const MIN_WAY_M = 40;
/** The centre is a zone of its own when no neighbourhood on the map is nearer to it than this. */
const CENTRE_M = 550;
/** The old town is looked for this near the point the map gives as the centre, in circles this large. */
const HEART_REACH_M = 1_500;
const HEART_M = 350;
/** A name in the same district wins while it is no further than this many times the nearest one. */
const DISTRICT_PULL = 1.6;
/** Housing estates are only a zone when there is no real neighbourhood this near. */
const ESTATE_M = 1_200;
const ESTATE = /^(urbanizaci[oó]n|residencial|complejo|conjunto|sector|edificio|pol[ií]gono|parque empresarial)\b/i;

const parse = (key: string): Cell => {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
};
const around = (key: string): string[] => {
  const { q, r } = parse(key);
  return NEIGHBOURS.map((n) => cellKey(q + n.q, r + n.r));
};

/** The terrain of every mapped cell inside the city limits. */
function paint(elements: readonly OsmElement[], origin: LatLon, inside: ReadonlySet<string>): Map<string, Terrain> {
  const painted = new Map<string, Terrain>();
  const put = (cells: Cell[], terrain: Terrain) => {
    for (const { q, r } of cells) if (inside.has(cellKey(q, r))) painted.set(cellKey(q, r), terrain);
  };
  // Streets first: in many cities nobody has drawn the residential areas, and a street can be walked.
  // They are the only elements asked for without tags.
  const streets = elements.filter((element) => element.type === 'way' && !element.tags && element.center);
  put(streets.map((street) => cellAt(toLocal(origin, street.center as LatLon))), 'residential');

  const shapes = elements
    .filter((element) => element.tags && (element.geometry || element.members))
    .map((element) => ({ tags: element.tags as Record<string, string>, outline: outlineOf(element, origin) }));

  for (const { terrain, matches, minArea } of LAYERS) {
    for (const { tags, outline } of shapes) {
      if (!matches(tags) || outline.length === 0) continue;
      const cells = cellsInside(outline);
      if (cells.length > 0) put(cells, terrain);
      else {
        const { centre, area } = extentOf(outline);
        if (area >= minArea) put([cellAt(centre)], terrain);
      }
    }
  }
  const lines: Outline[] = shapes.filter(({ tags }) => tags.waterway === 'river' || tags.natural === 'coastline').map(({ outline }) => outline);
  for (const outline of lines) put(cellsAlong(outline), 'water');
  return painted;
}

/** The cells with a street or a path to walk on. Null when the map does not say (see cityQuery). */
function walkableCells(elements: readonly OsmElement[], origin: LatLon): Set<string> | null {
  const mark = elements.findIndex(({ type }) => type === 'count');
  if (mark < 0) return null;
  const metres = new Map<string, number>();
  for (const way of elements.slice(mark + 1)) {
    const stretches = way.center ? [{ cell: cellAt(toLocal(origin, way.center)), metres: MIN_WAY_M }] : stretchesAlong(outlineOf(way, origin));
    for (const { cell, metres: more } of stretches) metres.set(cellKey(cell.q, cell.r), (metres.get(cellKey(cell.q, cell.r)) ?? 0) + more);
  }
  return new Set([...metres].filter(([, total]) => total >= MIN_WAY_M).map(([key]) => key));
}

/** Keeps the town and its edges, and fills the gaps the map leaves between its blocks. */
function townOf(painted: Map<string, Terrain>, inside: ReadonlySet<string>, centre: string, walkable: ReadonlySet<string> | null): Map<string, Terrain> {
  const town = new Map(painted);
  if (inside.has(centre) && !town.has(centre)) town.set(centre, 'residential');
  for (let pass = 0; pass < 2; pass += 1) {
    const gaps = new Map<string, number>();
    for (const [key, terrain] of town) {
      if (!URBAN.has(terrain)) continue;
      for (const next of around(key)) if (inside.has(next) && !town.has(next)) gaps.set(next, (gaps.get(next) ?? 0) + 1);
    }
    for (const [key, sides] of gaps) if (sides >= 3) town.set(key, 'residential');
  }

  let edge = [...town].filter(([, terrain]) => URBAN.has(terrain)).map(([key]) => key);
  const near = new Set(edge);
  for (let ring = 0; ring < OUTSKIRTS; ring += 1) {
    edge = edge.flatMap(around).filter((key) => town.has(key) && !near.has(key) && near.add(key));
  }

  const kept = new Map<string, Terrain>();
  const left = new Set([...town.keys()].filter((key) => near.has(key)));
  const clusters: string[][] = [];
  for (const start of left) {
    const cluster = [start];
    left.delete(start);
    for (let i = 0; i < cluster.length; i += 1) for (const next of around(cluster[i])) if (left.delete(next)) cluster.push(next);
    clusters.push(cluster);
  }
  const largest = Math.max(0, ...clusters.map((cluster) => cluster.length));
  for (const cluster of clusters) {
    if (cluster.length < Math.min(largest, Math.max(MIN_CLUSTER, largest * MIN_CLUSTER_SHARE))) continue;
    for (const key of cluster) if (!walkable || walkable.has(key) || key === centre) kept.set(key, town.get(key) as Terrain);
  }
  return kept;
}

/** The limits the map draws for a level of districts, as cells: which one each belongs to. */
function districtsOf(elements: readonly OsmElement[], origin: LatLon, level: string): Map<string, string> {
  const districtOf = new Map<string, string>();
  for (const element of elements) {
    if (element.tags?.boundary !== 'administrative' || element.tags.admin_level !== level || !element.tags.name) continue;
    for (const { q, r } of cellsInside(outlineOf(element, origin))) districtOf.set(cellKey(q, r), element.tags.name);
  }
  return districtOf;
}

/**
 * Splits the cells in neighbourhoods. The ones whose limits are on the map keep them; the rest are
 * only a name on a point, so each cell joins the nearest one of its own district.
 */
/** How well known a sight is: a name in many languages is a fair measure. */
const fameOf = (tags: Record<string, string>): number =>
  Object.keys(tags).filter((tag) => tag.startsWith('name:') || tag.startsWith('wikipedia')).length + (tags.tourism ? 2 : 0);

/** The middle of the best-known sights. The point the map gives as the centre can be several streets away (Burgos). */
function oldTown(elements: readonly OsmElement[], origin: LatLon): Point {
  const sights = elements.flatMap(({ tags, center, lat, lon }) => {
    const at = center ?? (lat !== undefined && lon !== undefined ? { lat, lon } : null);
    if (!at || !tags?.name || tags.place || !(tags.historic || tags.tourism || tags.amenity)) return [];
    const point = toLocal(origin, at);
    return Math.hypot(point.x, point.y) <= HEART_REACH_M ? [{ ...point, fame: fameOf(tags) }] : [];
  });
  let [heart, most] = [{ x: 0, y: 0 }, 0];
  for (const { x, y } of sights) {
    const near = sights.filter((other) => Math.hypot(other.x - x, other.y - y) <= HEART_M);
    const fame = near.reduce((sum, one) => sum + one.fame, 0);
    if (fame <= most) continue;
    most = fame;
    heart = { x: near.reduce((sum, one) => sum + one.x * one.fame, 0) / fame, y: near.reduce((sum, one) => sum + one.y * one.fame, 0) / fame };
  }
  return heart;
}

function zonesOf(
  town: Map<string, Terrain>,
  elements: readonly OsmElement[],
  origin: LatLon,
  words: ZoneWords,
): { names: string[]; zoneOf: Map<string, number> } {
  const barrios = districtsOf(elements, origin, '10');
  const districts = districtsOf(elements, origin, '9');
  const inTown = (point: Point) => {
    const { q, r } = cellAt(point);
    return town.has(cellKey(q, r));
  };
  const far = (from: Point, among: Iterable<Point>, metres: number) => [...among].every(({ x, y }) => Math.hypot(x - from.x, y - from.y) > metres);

  const drawn = new Map<string, Point[]>();
  for (const key of town.keys()) {
    const name = barrios.get(key);
    if (name) drawn.set(name, [...(drawn.get(name) ?? []), cellCentre(parse(key))]);
  }
  const places = new Map<string, Point>();
  /** The smaller kinds of place, which give way first when there are too many. */
  const minor = new Set<string>();
  if (drawn.size >= MIN_NAMED_ZONES) {
    const middle = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    for (const [name, points] of drawn) places.set(name, { x: middle(points.map(({ x }) => x)), y: middle(points.map(({ y }) => y)) });
  } else {
    drawn.clear();
    const estates: [string, Point][] = [];
    for (const { tags, center, lat, lon } of elements) {
      // A borough is a district: it holds neighbourhoods, it is not one.
      if (!tags?.name || !tags.place || tags.place === 'borough' || tags.tourism || tags.leisure) continue;
      const at = center ?? (lat !== undefined && lon !== undefined ? { lat, lon } : null);
      if (!at || places.has(tags.name)) continue;
      const point = toLocal(origin, at);
      if (!inTown(point)) continue;
      if (ESTATE.test(tags.name)) estates.push([tags.name, point]);
      else places.set(tags.name, point);
      if (tags.place !== 'suburb') minor.add(tags.name);
    }
    for (const [name, point] of estates) if (far(point, places.values(), ESTATE_M)) places.set(name, point);
    // Hardly any map names the centre itself: without it, the old town would go to whoever is nearest.
    const heart = oldTown(elements, origin);
    if (places.size >= MIN_NAMED_ZONES && !places.has(words.centre) && far(heart, places.values(), CENTRE_M)) places.set(words.centre, heart);
  }

  const cells = [...town.keys()].map((key) => ({ key, centre: cellCentre(parse(key)) }));
  const districtAt = (point: Point) => {
    const { q, r } = cellAt(point);
    return districts.get(cellKey(q, r));
  };
  const nearest = (from: Point, among: Iterable<[string, Point]>): string => {
    let [best, distance] = ['', Infinity];
    for (const [name, { x, y }] of among) {
      const d = (x - from.x) ** 2 + (y - from.y) ** 2;
      if (d < distance) [best, distance] = [name, d];
    }
    return best;
  };
  const home = ({ key, centre }: (typeof cells)[number]): string => {
    const own = barrios.get(key);
    if (own && drawn.has(own) && places.has(own)) return own;
    const district = districts.get(key);
    const name = nearest(centre, places);
    const neighbours = district ? [...places].filter(([, point]) => districtAt(point) === district) : [];
    if (neighbours.length === 0) return name;
    const ours = nearest(centre, neighbours);
    const away = (to: string) => Math.hypot((places.get(to) as Point).x - centre.x, (places.get(to) as Point).y - centre.y);
    // A district can be a ring around the city: its nearest name may be on the other side.
    return away(ours) <= away(name) * DISTRICT_PULL ? ours : name;
  };

  if (places.size < MIN_NAMED_ZONES) {
    places.clear();
    const xs = cells.map(({ centre }) => centre.x).sort((a, b) => a - b);
    const ys = cells.map(({ centre }) => centre.y).sort((a, b) => a - b);
    const at = (values: number[], share: number) => values[Math.floor((values.length - 1) * share)] ?? 0;
    const middle = { x: at(xs, 0.5), y: at(ys, 0.5) };
    places.set(words.centre, middle);
    places.set(words.north, { ...middle, y: at(ys, 0.95) });
    places.set(words.south, { ...middle, y: at(ys, 0.05) });
    places.set(words.east, { ...middle, x: at(xs, 0.95) });
    places.set(words.west, { ...middle, x: at(xs, 0.05) });
  }

  const members = new Map<string, typeof cells>([...places.keys()].map((name) => [name, []]));
  for (const cell of cells) members.get(home(cell))?.push(cell);
  while (places.size > 1) {
    const small = [...members].filter(([, own]) => own.length < MIN_ZONE_CELLS);
    if (small.length === 0 && places.size <= MAX_ZONES) break;
    const candidates = small.length > 0 ? small : [...members];
    const lesser = candidates.filter(([name]) => minor.has(name));
    const [name, smallest] = (lesser.length > 0 ? lesser : candidates).reduce((a, b) => (b[1].length < a[1].length ? b : a));
    places.delete(name);
    members.delete(name);
    for (const cell of smallest) members.get(home(cell))?.push(cell);
  }

  const names = [...members.keys()].sort((a, b) => a.localeCompare(b, 'es'));
  const zoneOf = new Map<string, number>();
  names.forEach((name, zone) => members.get(name)?.forEach(({ key }) => zoneOf.set(key, zone)));
  gatherPieces(zoneOf);
  return { names, zoneOf };
}

/** The cells that got cut off from the rest of their zone go to the one they touch the most. */
function gatherPieces(zoneOf: Map<string, number>): void {
  const pieces: { zone: number; cells: string[] }[] = [];
  const left = new Set(zoneOf.keys());
  for (const start of left) {
    left.delete(start);
    const zone = zoneOf.get(start) as number;
    const cells = [start];
    for (let i = 0; i < cells.length; i += 1) for (const next of around(cells[i])) if (zoneOf.get(next) === zone && left.delete(next)) cells.push(next);
    pieces.push({ zone, cells });
  }
  const largest = new Map<number, string[]>();
  for (const { zone, cells } of pieces) if (cells.length > (largest.get(zone)?.length ?? 0)) largest.set(zone, cells);
  for (const { zone, cells } of pieces) {
    if (largest.get(zone) === cells) continue;
    const touched = new Map<number, number>();
    for (const cell of cells) for (const next of around(cell)) {
      const other = zoneOf.get(next);
      if (other !== undefined && other !== zone) touched.set(other, (touched.get(other) ?? 0) + 1);
    }
    // A piece on its own, across a gap, stays with its zone.
    if (touched.size === 0) continue;
    const [to] = [...touched].reduce((a, b) => (b[1] > a[1] ? b : a));
    for (const cell of cells) zoneOf.set(cell, to);
  }
}

interface Spot {
  key: string;
  zone: number;
  name: string;
  fame: number;
}

/** Fame of what is only good when a zone has nothing better: a park with a name, or any corner of it. */
const PARK = -1;
const CORNER = -2;

/** What each zone has worth a visit, one per cell. */
function spotsOf(elements: readonly OsmElement[], origin: LatLon, zoneOf: Map<string, number>, zones: string[]): Spot[] {
  const found = new Map<string, Spot>();
  const add = ({ x, y }: Point, name: string, fame: number) => {
    const { q, r } = cellAt({ x, y });
    const key = cellKey(q, r);
    const zone = zoneOf.get(key);
    if (zone !== undefined && fame > (found.get(key)?.fame ?? -Infinity)) found.set(key, { key, zone, name, fame });
  };
  for (const element of elements) {
    const { tags, center, lat, lon } = element;
    if (!tags?.name || tags.place || tags.boundary === 'administrative') continue;
    const at = center ?? (lat !== undefined && lon !== undefined ? { lat, lon } : null);
    if (at && (tags.historic || tags.tourism || tags.amenity || tags.leisure === 'stadium')) {
      add(toLocal(origin, at), tags.name, fameOf(tags));
    } else if (tags.leisure === 'park') {
      const outline = outlineOf(element, origin);
      if (outline.length > 0) add(extentOf(outline).centre, tags.name, PARK);
    }
  }
  const served = new Set([...found.values()].map(({ zone }) => zone));
  for (const [key, zone] of zoneOf) {
    if (served.has(zone)) continue;
    served.add(zone);
    found.set(key, { key, zone, name: zones[zone], fame: CORNER });
  }
  return [...found.values()].sort((a, b) => b.fame - a.fame || a.key.localeCompare(b.key));
}

/**
 * Where the legendaries wait: all over the city, or the old town would keep them all. The best-known
 * place of each zone comes before the second of any, and as far from one another as the city allows.
 */
function landmarksOf(elements: readonly OsmElement[], origin: LatLon, zoneOf: Map<string, number>, zones: string[], random: Random): CityLandmark[] {
  const spots = spotsOf(elements, origin, zoneOf, zones);
  const chosen: Spot[] = [];
  const inZone = new Array<number>(zones.length).fill(0);
  let gap = Math.max(1, Math.round(Math.sqrt(zoneOf.size / LEGENDARIES.length)));
  while (chosen.length < LEGENDARIES.length && gap > 0) {
    const free = spots.filter(({ key }) => chosen.every((other) => cellDistance(parse(key), parse(other.key)) >= gap));
    if (free.length === 0) {
      gap -= 1;
      continue;
    }
    // They come by fame, so the first of the emptiest zones is the one.
    const next = free.reduce((a, b) => (inZone[b.zone] < inZone[a.zone] ? b : a));
    chosen.push(next);
    inZone[next.zone] += 1;
  }

  return shuffled(LEGENDARIES, random).map((species, i) => {
    const { key, name, zone } = chosen[i % chosen.length];
    return { ...parse(key), name, zone, species };
  });
}

/** Where gyms are built, if there is any: where people go. */
const GYM_TERRAINS: ReadonlySet<Terrain> = new Set(['commercial', 'sports', 'culture', 'residential', 'park']);

/** Eight gyms: one near the middle of a zone, the next where it is most missed, never on top of a legendary. */
function gymsOf(cells: readonly CityCell[], landmarks: readonly CityLandmark[], zones: number, random: Random): CityGym[] {
  const taken = new Set(landmarks.map(({ q, r }) => cellKey(q, r)));
  const middles = Array.from({ length: zones }, (_, zone) => {
    const own = cells.filter((cell) => cell.zone === zone);
    const [q, r] = [own.reduce((sum, cell) => sum + cell.q, 0) / own.length, own.reduce((sum, cell) => sum + cell.r, 0) / own.length];
    // Anywhere else counts as further away.
    const cost = (cell: CityCell) => cellDistance(cell, { q, r }) + (GYM_TERRAINS.has(cell.terrain) ? 0 : 3) + (taken.has(cellKey(cell.q, cell.r)) ? 100 : 0);
    return own.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  });
  // A town with fewer zones than gyms has several in one.
  const spots = middles.length >= GYMS_PER_CITY ? middles : [...middles, ...shuffled(cells.filter((cell) => !taken.has(cellKey(cell.q, cell.r)) && !middles.includes(cell)), random)];
  const chosen: CityCell[] = [];
  const missed = (cell: Cell) => (chosen.length === 0 ? -cellDistance(cell, { q: 0, r: 0 }) : Math.min(...chosen.map((other) => cellDistance(cell, other))));
  while (chosen.length < Math.min(GYMS_PER_CITY, spots.length)) {
    const distances = spots.map(missed);
    chosen.push(spots[distances.indexOf(Math.max(...distances))]);
  }
  return shuffled(leadersFor(random), random)
    .slice(0, chosen.length)
    .map(({ key }, i) => ({ q: chosen[i].q, r: chosen[i].r, zone: chosen[i].zone, leader: key }));
}

/** Fountains stand in for water where there is hardly any. */
function addFountains(town: Map<string, Terrain>, elements: readonly OsmElement[], origin: LatLon): void {
  if ([...town.values()].filter((terrain) => terrain === 'water').length >= MIN_ZONE_CELLS) return;
  for (const { tags, center, lat, lon } of elements) {
    if (tags?.amenity !== 'fountain') continue;
    const at = center ?? (lat !== undefined && lon !== undefined ? { lat, lon } : null);
    if (!at) continue;
    const { q, r } = cellAt(toLocal(origin, at));
    if (['residential', 'park'].includes(town.get(cellKey(q, r)) ?? '')) town.set(cellKey(q, r), 'water');
  }
}

/** Turns OpenStreetMap's drawing of a city into the game's: cells, zones, habitats and landmarks. */
export function buildCity(elements: readonly OsmElement[], boundary: Boundary, origin: LatLon, seed: number, words: ZoneWords): CityMap {
  const random = seededRandom(seed);
  const reach = 80;
  const inside = new Set(
    cellsInside(outlineOfBoundary(boundary, origin))
      .filter((cell) => cellDistance(cell, { q: 0, r: 0 }) <= reach)
      .map(({ q, r }) => cellKey(q, r)),
  );
  // What comes after the mark is only for walking: a track through the fields is no town.
  const mark = elements.findIndex(({ type }) => type === 'count');
  const town = townOf(paint(elements.slice(0, mark < 0 ? undefined : mark), origin, inside), inside, cellKey(0, 0), walkableCells(elements, origin));
  addFountains(town, elements, origin);
  const { names, zoneOf } = zonesOf(town, elements, origin, words);
  const cells = [...town].map(([key, terrain]): CityCell => ({ ...parse(key), zone: zoneOf.get(key) as number, terrain }));
  const landmarks = landmarksOf(elements, origin, zoneOf, names, random);
  return {
    zones: names.map((name) => ({ name })),
    cells,
    landmarks,
    habitats: spreadSpecies(cells, names.length, STARTERS, random),
    gyms: gymsOf(cells, landmarks, names.length, random),
  };
}
