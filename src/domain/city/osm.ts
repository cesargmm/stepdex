import type { LatLon } from './hexGrid';

/** The part of an Overpass answer the city is drawn from. */
export interface OsmElement {
  /** A `count` is only a mark: see cityQuery. */
  type: 'node' | 'way' | 'relation' | 'count';
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  center?: LatLon;
  geometry?: (LatLon | null)[];
  members?: { type: string; role?: string; geometry?: (LatLon | null)[] }[];
}

/** GeoJSON, longitude first, as Nominatim gives a city's limits. */
export type Boundary =
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'MultiPolygon'; coordinates: [number, number][][][] };

export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** How far from the centre the city goes, however large its municipality is. */
const REACH_KM = 11;
const KM_PER_DEGREE = 111.32;

/** The city's own limits, but no further than a long walk from its centre. */
export function searchArea(centre: LatLon, limits: BoundingBox): BoundingBox {
  const dLat = REACH_KM / KM_PER_DEGREE;
  const dLon = dLat / Math.cos((centre.lat * Math.PI) / 180);
  return {
    south: Math.max(limits.south, centre.lat - dLat),
    west: Math.max(limits.west, centre.lon - dLon),
    north: Math.min(limits.north, centre.lat + dLat),
    east: Math.min(limits.east, centre.lon + dLon),
  };
}

/** Ways a person can take. Pavements and crossings go along streets that are already here. */
const WALKABLE = 'way[highway~"^(residential|living_street|pedestrian|unclassified|tertiary|secondary|primary|footway|path|track|cycleway|steps)$"][access!~"^(private|no)$"][footway!~"^(sidewalk|crossing)$"]';
/** Shorter ways than this, in metres, are placed by their middle alone: it saves most of the download. */
const SHORT_WAY_M = 250;

/**
 * Everything buildCity reads, in Overpass's language. The streets with houses come without tags, and
 * after the count, everything that can be walked. Relations are asked for whole: with `tags` their
 * outline does not come.
 */
export function cityQuery({ south, west, north, east }: BoundingBox): string {
  const box = [south, west, north, east].map((value) => value.toFixed(5)).join(',');
  return `[out:json][timeout:90][bbox:${box}];
(
 way[landuse~"^(residential|commercial|retail|industrial|railway|forest|cemetery|quarry|education|port)$"];
 relation[landuse~"^(residential|commercial|retail|industrial|forest|cemetery|quarry)$"][type=multipolygon];
 way[leisure~"^(park|golf_course|stadium|sports_centre)$"];
 relation[leisure~"^(park|stadium|sports_centre)$"][type=multipolygon];
 way[natural~"^(water|wood|heath|bare_rock|beach|sand|coastline|wetland)$"];
 relation[natural~"^(water|wood)$"][type=multipolygon];
 way[waterway=river];
 way[amenity~"^(university|hospital)$"];
 relation[boundary=administrative][admin_level~"^(9|10)$"][name];
)->.shapes;
way.shapes;
out tags geom qt;
relation.shapes;
out geom qt;
(
 nwr[place~"^(suburb|quarter|neighbourhood)$"][name];
 nwr[historic][wikidata][name];
 nwr[tourism~"^(museum|attraction|viewpoint)$"][wikidata][name];
 nwr[amenity~"^(theatre|place_of_worship|townhall|library)$"][wikidata][name];
 nwr[leisure=stadium][name];
 nwr[amenity=fountain];
);
out tags center qt;
way[highway~"^(residential|living_street|pedestrian)$"];
out ids center qt;
out count;
${WALKABLE}->.w;
way.w(if:length()<=${SHORT_WAY_M});
out ids center qt;
way.w(if:length()>${SHORT_WAY_M});
out ids geom qt;`;
}

/** The node that marks the centre of a municipality: its own middle may be out in the fields. */
export const centreQuery = (osmId: number): string => `[out:json][timeout:30];relation(${osmId});node(r:"admin_centre");out;`;
