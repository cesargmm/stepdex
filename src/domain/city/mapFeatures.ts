import { Cell, cellCentre, cellCorners, cellKey, LatLon, NEIGHBOURS, Point, toLatLon } from './hexGrid';
import type { Terrain } from './terrain';

export interface MapCell extends Cell {
  zone: number;
  terrain: Terrain;
  visitedAt: number | null;
  closed: boolean;
}
type LngLat = [number, number];
/** What an unexplored cell is to the map: still to do, done, or left out by the user. */
export type CellState = 'todo' | 'done' | 'closed';
export interface MapFeatures {
  cells: GeoJSON.FeatureCollection<GeoJSON.Polygon, { state: CellState; terrain: Terrain }>;
  /** The lines between zones and around the city. */
  borders: GeoJSON.FeatureCollection<GeoJSON.MultiLineString>;
  /** Where to write each zone's name. */
  labels: GeoJSON.FeatureCollection<GeoJSON.Point, { zone: number }>;
}

/** Corners i and i + 1 of a cell face this neighbour (hexGrid.ts gives corners clockwise from the top). */
const FACING = Array.from({ length: 6 }, (_, side) => {
  const angle = Math.PI / 2 - ((side + 0.5) * Math.PI) / 3;
  const towards = (cell: Cell) => Math.sqrt(3) * (cell.q + cell.r / 2) * Math.cos(angle) + 1.5 * cell.r * Math.sin(angle);
  return NEIGHBOURS.reduce((best, next) => (towards(next) > towards(best) ? next : best));
});

export const stateOf = ({ visitedAt, closed }: Pick<MapCell, 'visitedAt' | 'closed'>): CellState => (visitedAt !== null ? 'done' : closed ? 'closed' : 'todo');

const lngLat = (origin: LatLon, point: Point): LngLat => {
  const { lat, lon } = toLatLon(origin, point);
  return [lon, lat];
};
export const cellLngLat = (origin: LatLon, cell: Cell): LngLat => lngLat(origin, cellCentre(cell));

export function outlineOfCell(origin: LatLon, cell: Cell): GeoJSON.Polygon {
  const corners = cellCorners(cell).map((corner) => lngLat(origin, corner));
  return { type: 'Polygon', coordinates: [[...corners, corners[0]]] };
}

/** The box around some cells, as west, south, east, north. */
export function boundsOf(origin: LatLon, cells: readonly Cell[]): [number, number, number, number] {
  const points = cells.flatMap((cell) => cellCorners(cell).map((corner) => lngLat(origin, corner)));
  const [lons, lats] = [points.map(([lon]) => lon), points.map(([, lat]) => lat)];
  const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
  const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
  return [least(lons), least(lats), most(lons), most(lats)];
}

let last: { origin: LatLon; cells: readonly MapCell[]; features: MapFeatures } | null = null;

/** The game's city as the map draws it. Walking only changes how a few cells are, so the rest is kept from the last time. */
export function mapFeatures(origin: LatLon, cells: readonly MapCell[]): MapFeatures {
  const before = last;
  const same =
    before !== null && before.origin.lat === origin.lat && before.origin.lon === origin.lon && before.cells.length === cells.length &&
    cells.every(({ q, r, zone, terrain }, i) => q === before.cells[i].q && r === before.cells[i].r && zone === before.cells[i].zone && terrain === before.cells[i].terrain);
  const features = same ? { ...before.features, cells: repainted(before.features.cells, cells) } : draw(origin, cells);
  last = { origin, cells, features };
  return features;
}

const repainted = (drawn: MapFeatures['cells'], cells: readonly MapCell[]): MapFeatures['cells'] => ({
  ...drawn,
  features: drawn.features.map((feature, i) => {
    const state = stateOf(cells[i]);
    return feature.properties.state === state ? feature : { ...feature, properties: { ...feature.properties, state } };
  }),
});

function draw(origin: LatLon, cells: readonly MapCell[]): MapFeatures {
  const zoneOf = new Map(cells.map(({ q, r, zone }) => [cellKey(q, r), zone]));
  const lines: LngLat[][] = [];
  const zones = new Map<number, MapCell[]>();
  for (const cell of cells) {
    const own = zones.get(cell.zone);
    if (own) own.push(cell);
    else zones.set(cell.zone, [cell]);
    const corners = cellCorners(cell);
    FACING.forEach((next, side) => {
      const other = zoneOf.get(cellKey(cell.q + next.q, cell.r + next.r));
      // Between two zones the line is drawn once, from the one that comes first.
      if (other === undefined || other > cell.zone) lines.push([corners[side], corners[(side + 1) % 6]].map((corner) => lngLat(origin, corner)));
    });
  }
  const labels = [...zones].map(([zone, own]): GeoJSON.Feature<GeoJSON.Point, { zone: number }> => {
    const centres = own.map(cellCentre);
    const middle = { x: centres.reduce((sum, { x }) => sum + x, 0) / own.length, y: centres.reduce((sum, { y }) => sum + y, 0) / own.length };
    // On one of its cells: the middle of a curved zone is outside it.
    const distance = ({ x, y }: Point) => (x - middle.x) ** 2 + (y - middle.y) ** 2;
    const at = centres.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    return { type: 'Feature', properties: { zone }, geometry: { type: 'Point', coordinates: lngLat(origin, at) } };
  });
  return {
    cells: {
      type: 'FeatureCollection',
      features: cells.map((cell) => ({ type: 'Feature', properties: { state: stateOf(cell), terrain: cell.terrain }, geometry: outlineOfCell(origin, cell) })),
    },
    borders: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }] },
    labels: { type: 'FeatureCollection', features: labels },
  };
}
