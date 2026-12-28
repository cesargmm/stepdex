import { CityResult, downloadCity, searchCities } from '@/services/city/download';

import { LIMITS, ORIGIN, TOWN, WORDS } from '../test/city';

const CITY: CityResult = { osmId: 1, name: 'Prueba', region: '', ...ORIGIN, limits: { south: 39.9, west: -3.1, north: 40.1, east: -2.9 }, boundary: LIMITS };
const full = { ok: false, status: 502 };
const answer = (body: unknown) => ({ ok: true, json: async () => body });
const fetchMock = jest.fn();
const progress = { onBusy: jest.fn(), onBuild: async () => {} };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  fetchMock.mockReset();
  global.fetch = fetchMock;
});
afterEach(() => jest.useRealTimers());

it('keeps asking while the server is full', async () => {
  fetchMock
    .mockResolvedValueOnce(full)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(answer({ elements: [{ type: 'node', id: 1, ...ORIGIN }] }))
    // Half the data is no answer.
    .mockResolvedValueOnce(answer({ elements: [], remark: 'runtime error: timed out' }))
    .mockResolvedValueOnce(answer({ elements: TOWN }));
  const download = downloadCity(CITY, WORDS, progress);
  await jest.runAllTimersAsync();
  expect((await download).map.zones).toHaveLength(3);
  expect(progress.onBusy).toHaveBeenCalledTimes(3);
});

it('gives up in the end, and says when a place has no map', async () => {
  fetchMock.mockResolvedValue(full);
  const refused = expect(downloadCity(CITY, WORDS, progress)).rejects.toMatchObject({ reason: 'offline' });
  await jest.runAllTimersAsync();
  await refused;
  fetchMock.mockResolvedValue(answer({ elements: [] }));
  await expect(downloadCity(CITY, WORDS, progress)).rejects.toMatchObject({ reason: 'empty' });
});

it('offers only towns with limits, and never says who asks', async () => {
  const place = { osm_type: 'relation', osm_id: 7, lat: '40', lon: '-3', name: 'Prueba', addresstype: 'city', boundingbox: ['39', '41', '-4', '-2'], geojson: LIMITS, address: { state: 'Aragón' } };
  fetchMock.mockResolvedValue(answer([place, { ...place, addresstype: 'road' }, { ...place, geojson: { type: 'Point' } }]));
  expect(await searchCities('Prueba', 'es')).toMatchObject([{ osmId: 7, region: 'Aragón', limits: { south: 39, west: -4, north: 41, east: -2 } }]);
  expect(fetchMock.mock.calls[0][1].headers['User-Agent']).toMatch(/^Stepdex\/[\d.]+ \(\w+\)$/);
});
