import i18n from 'i18next';

import { City, cityRepository } from '@/data/repositories/CityRepository';
import { letTheScreenPaint } from '@/services/files/files';
import { syncWalk } from '@/services/walk/sync';

import { CityError, CityResult, downloadCity, searchCities } from './download';

/** Downloads a city and saves it. One that was already here gets today's map and keeps what was explored. */
export async function prepareCity(city: CityResult, onStatus: (text: string) => void): Promise<void> {
  const t = i18n.t.bind(i18n);
  onStatus(t('city.downloading', { name: city.name }));
  const words = { centre: t('city.centre'), north: t('city.north'), south: t('city.south'), east: t('city.east'), west: t('city.west') };
  // Hexagons are counted from the centre: another centre would move everything already walked.
  const known = cityRepository.list().find(({ osmId }) => osmId === city.osmId);
  const { origin, map } = await downloadCity(
    city,
    words,
    {
      onBusy: () => onStatus(t('city.busy')),
      onBuild: async () => {
        onStatus(t('city.building'));
        await letTheScreenPaint();
      },
    },
    known && { lat: known.lat, lon: known.lon },
  );
  // What was walked up to now is noted on the map it was walked on.
  syncWalk();
  cityRepository.add({ osmId: city.osmId, name: city.name, region: city.region, ...origin }, map, Date.now());
}

/** Gives a city the map and the places it would have if it were added now. */
export async function updateCity(city: City, onStatus: (text: string) => void): Promise<void> {
  onStatus(i18n.t('city.searching'));
  const found = (await searchCities(city.name, i18n.language)).find(({ osmId }) => osmId === city.osmId);
  if (!found) throw new CityError('offline');
  await prepareCity(found, onStatus);
}

/** What to tell the user when either fails. */
export function cityProblem(error: unknown): string {
  if (error instanceof CityError) return i18n.t(`city.${error.reason}`);
  console.warn(error);
  return i18n.t('city.failed');
}
