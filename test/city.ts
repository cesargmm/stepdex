import { buildCity } from '@/domain/city/buildCity';
import type { LatLon } from '@/domain/city/hexGrid';
import type { Boundary, OsmElement } from '@/domain/city/osm';
import { cityRepository } from '@/data/repositories/CityRepository';

export const ORIGIN: LatLon = { lat: 40, lon: -3 };
export const WORDS = { centre: 'Centro', north: 'Norte', south: 'Sur', east: 'Este', west: 'Oeste' };
const DEGREE_M = 111_320;

/** Metres east and north of the origin. */
const point = (x: number, y: number): LatLon => ({ lat: ORIGIN.lat + y / DEGREE_M, lon: ORIGIN.lon + x / (DEGREE_M * Math.cos((ORIGIN.lat * Math.PI) / 180)) });
const square = (x: number, y: number, side: number): LatLon[] => {
  const h = side / 2;
  return [point(x - h, y - h), point(x + h, y - h), point(x + h, y + h), point(x - h, y + h), point(x - h, y - h)];
};
let ids = 0;
const area = (tags: Record<string, string>, x: number, y: number, side: number): OsmElement => ({ type: 'way', id: (ids += 1), tags, geometry: square(x, y, side) });
const place = (tags: Record<string, string>, x: number, y: number): OsmElement => ({ type: 'node', id: (ids += 1), tags, ...point(x, y) });

/** A small town: houses, a park, a pond and a factory, with three neighbourhoods and one sight. */
export const TOWN: OsmElement[] = [
  area({ landuse: 'residential' }, 0, 0, 5_000),
  area({ leisure: 'park' }, -1_500, 1_500, 1_200),
  area({ natural: 'water' }, 1_500, 1_500, 900),
  area({ landuse: 'industrial' }, 1_500, -1_500, 1_200),
  place({ place: 'suburb', name: 'Centro' }, 0, 0),
  place({ place: 'suburb', name: 'Lago' }, 1_500, 1_500),
  place({ place: 'suburb', name: 'Parque' }, -1_500, 1_500),
  place({ tourism: 'attraction', name: 'Torre', wikidata: 'Q1' }, 0, 0),
];
export const LIMITS: Boundary = { type: 'Polygon', coordinates: [square(0, 0, 8_000).map(({ lat, lon }) => [lon, lat])] };

export const sight = (name: string, x: number, y: number) => place({ tourism: 'attraction', name, wikidata: 'Q2' }, x, y);
export const buildTown = (more: OsmElement[] = []) => buildCity([...TOWN, ...more], LIMITS, ORIGIN, 1, WORDS);
export const saveTown = (osmId = 1): string => cityRepository.add({ osmId, name: 'Prueba', region: '', ...ORIGIN }, buildTown(), 1);
