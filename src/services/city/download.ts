import { Platform } from 'react-native';

import { version } from '../../../package.json';
import { buildCity, CityMap, ZoneWords } from '@/domain/city/buildCity';
import type { LatLon } from '@/domain/city/hexGrid';
import { Boundary, BoundingBox, centreQuery, cityQuery, OsmElement, searchArea } from '@/domain/city/osm';

/** A city as Nominatim finds it, before its map is downloaded. */
export interface CityResult extends LatLon {
  osmId: number;
  name: string;
  /** "Zaragoza, Aragón", to tell namesakes apart. */
  region: string;
  limits: BoundingBox;
  boundary: Boundary;
}

/** Why there is no city: no connection (or no server able to answer), or a place with nothing to walk. */
export class CityError extends Error {
  constructor(readonly reason: 'offline' | 'empty') {
    super(reason);
  }
}

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const OVERPASS_SPARE = 'https://overpass.private.coffee/api/interpreter';
/**
 * The public map servers refuse for seconds at a time when they are full, and ask to be tried again
 * after longer and longer waits. This goes on for about three minutes.
 */
const TRIES = 10;
const FIRST_WAIT_MS = 2_000;
const LONGEST_WAIT_MS = 30_000;
/** One try in this many goes to the spare server, which is slower and full more often. */
const SPARE_EVERY = 3;
const TIMEOUT_MS = 100_000;
/** Both services ask apps to say who they are; nothing about the user goes with it. */
const HEADERS = { 'User-Agent': `Stepdex/${version} (${Platform.OS})`, Accept: 'application/json' };
const TOWNS = ['city', 'town', 'village', 'municipality', 'hamlet'];
/** Fewer cells than this is no town. */
const MIN_CELLS = 5;

async function request(url: string, init?: RequestInit): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, headers: { ...HEADERS, ...init?.headers }, signal: abort.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function overpass(query: string, onBusy: () => void): Promise<OsmElement[]> {
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    try {
      const answer = (await request(attempt % SPARE_EVERY === 0 ? OVERPASS_SPARE : OVERPASS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      })) as { elements?: OsmElement[]; remark?: string };
      // It answers 200 with half the data and a remark when it runs out of time.
      if (answer.elements && !answer.remark) return answer.elements;
    } catch {
      // Full, or no connection: the next try may have better luck.
    }
    if (attempt === TRIES) break;
    onBusy();
    await new Promise((resolve) => setTimeout(resolve, Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** (attempt - 1))));
  }
  throw new CityError('offline');
}

interface Place {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  name: string;
  addresstype?: string;
  boundingbox: [string, string, string, string];
  geojson?: { type: string };
  address?: { state?: string; province?: string };
}

/** Municipalities of Spain with that name. */
export async function searchCities(text: string, language: string): Promise<CityResult[]> {
  const params = Object.entries({
    q: text.trim(),
    format: 'jsonv2',
    countrycodes: 'es',
    polygon_geojson: '1',
    polygon_threshold: '0.0005',
    addressdetails: '1',
    limit: '10',
    'accept-language': language,
  }).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  const places = (await request(`${NOMINATIM}?${params.join('&')}`).catch(() => {
    throw new CityError('offline');
  })) as Place[];
  return places
    .filter(({ osm_type, addresstype, geojson }) => osm_type === 'relation' && TOWNS.includes(addresstype ?? '') && ['Polygon', 'MultiPolygon'].includes(geojson?.type ?? ''))
    .map(({ osm_id, lat, lon, name, boundingbox, geojson, address }) => {
      const [south, north, west, east] = boundingbox.map(Number);
      return {
        osmId: osm_id,
        name,
        region: [...new Set([address?.province, address?.state])].filter(Boolean).join(', '),
        lat: Number(lat),
        lon: Number(lon),
        limits: { south, west, north, east },
        boundary: geojson as unknown as Boundary,
      };
    });
}

interface Progress {
  /** A server was full and will be asked again. */
  onBusy: () => void;
  /** Before the long calculation, which blocks the screen. */
  onBuild: () => Promise<void>;
}

/** Downloads a city's map and turns it into the game's, around `centre` if it is already known. */
export async function downloadCity(
  city: CityResult,
  words: ZoneWords,
  { onBusy, onBuild }: Progress,
  centre?: LatLon,
): Promise<{ origin: LatLon; map: CityMap }> {
  // A municipality's own middle may be far out in the fields; the map knows where its centre is.
  const [node] = centre ? [centre] : await overpass(centreQuery(city.osmId), onBusy);
  const origin = node?.lat !== undefined && node.lon !== undefined ? { lat: node.lat, lon: node.lon } : { lat: city.lat, lon: city.lon };
  const elements = await overpass(cityQuery(searchArea(origin, city.limits)), onBusy);
  await onBuild();
  // The same city is always the same, whoever downloads it.
  const map = buildCity(elements, city.boundary, origin, city.osmId, words);
  if (map.cells.length < MIN_CELLS) throw new CityError('empty');
  return { origin, map };
}
