/**
 * Every screen drawn with a real (in-memory) database, in both languages: catches what the type
 * checker cannot, such as a crash while rendering or a text that does not exist.
 */
import i18n from 'i18next';
import React, { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createRoot } from 'test-renderer';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AppText } from '@/components/ui/AppText';
import { useItemTexts } from '@/components/useItemTexts';
import { avatarName, DEFAULT_AVATAR } from '@/domain/avatars';
import { decorationOf } from '@/domain/base/decorations';
import { trainerOpponent } from '@/domain/battle/opponent';
import { allItems } from '@/domain/game/items';
import { itemName } from '@/services/items';
import { LevelUpOverlay } from '@/components/LevelUpOverlay';
import { runMigrations } from '@/data/db/client';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { applyLanguage } from '@/i18n';
import { BagScreen } from '@/screens/Bag/BagScreen';
import { ShopScreen } from '@/screens/Bag/ShopScreen';
import { MovesScreen } from '@/screens/Pokemon/MovesScreen';
import { BaseScreen } from '@/screens/Base/BaseScreen';
import { BasesScreen } from '@/screens/Base/BasesScreen';
import { TowerScreen } from '@/screens/Base/TowerScreen';
import { BattleScreen } from '@/screens/Battle/BattleScreen';
import { BattlesScreen } from '@/screens/Battle/BattlesScreen';
import { BoxesScreen } from '@/screens/Boxes/BoxesScreen';
import { HomeScreen } from '@/screens/Home/HomeScreen';
import { MapScreen } from '@/screens/Map/MapScreen';
import { ZoneScreen } from '@/screens/Map/ZoneScreen';
import { ZonesScreen } from '@/screens/Map/ZonesScreen';
import { AvatarScreen } from '@/screens/Onboarding/AvatarScreen';
import { CityScreen } from '@/screens/Onboarding/CityScreen';
import { StarterScreen } from '@/screens/Onboarding/StarterScreen';
import { PokedexScreen } from '@/screens/Pokedex/PokedexScreen';
import { SpeciesScreen } from '@/screens/Pokedex/SpeciesScreen';
import { PokemonScreen } from '@/screens/Pokemon/PokemonScreen';
import { AvatarSettingScreen } from '@/screens/Settings/AvatarSettingScreen';
import { MeasurementScreen } from '@/screens/Settings/MeasurementScreen';
import { SettingsScreen } from '@/screens/Settings/SettingsScreen';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { saveTown } from '../test/city';

const mockRoute = { params: {} as object };
jest.mock('@react-navigation/native', () => ({ NavigationContext: jest.requireActual('react').createContext(undefined), useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: () => () => {} }), useRoute: () => mockRoute, useIsFocused: () => true }));
jest.mock('@maplibre/maplibre-react-native', () => {
  const Through = ({ children }: { children?: unknown }) => children ?? null;
  return { Map: Through, Camera: () => null, GeoJSONSource: Through, Images: () => null, Layer: () => null, UserLocation: Through, useCurrentPosition: () => undefined };
});
jest.mock('../modules/walk-tracker', () => {
  const state = {
    running: true, hasStepSensor: true, stepsToday: 1234,
    zone: 'Centro', terrain: 0, cell: [0, 0], pendingSteps: 0, pendingEncounters: 0, glyph: 'B', noticeHidden: false,
    items: [{ id: 'i', q: 0, r: 0, zone: 'Centro', here: true }, { id: 'j', q: 1, r: 0, zone: 'Centro', here: false }],
  };
  return { WalkTracker: { getState: () => state, readLog: () => '', takeBatches: () => '[]', setWorld: () => {}, setRoster: () => {}, takeGifts: () => '[]' } };
});

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 40, left: 0, right: 0, bottom: 24 } };
const problems: string[] = [];

/** Everything written on screen. */
function text(node: unknown): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(text).join(' ');
  return node && typeof node === 'object' && 'children' in node ? text(node.children) : '';
}

interface Drawn {
  props: Record<string, unknown>;
  children: unknown[];
}
function find(node: unknown, label: string): Drawn | null {
  if (Array.isArray(node)) return node.reduce<Drawn | null>((found, one) => found ?? find(one, label), null);
  if (!node || typeof node !== 'object' || !('props' in node)) return null;
  const one = node as Drawn;
  return one.props.accessibilityLabel === label && one.props.onClick ? one : find(one.children ?? [], label);
}

/** What is written on a screen, after pressing some of its buttons in turn. */
async function draw(element: React.ReactElement, params: object = {}, press: string[] = []): Promise<string> {
  mockRoute.params = params;
  const root = createRoot();
  await act(async () => {
    root.render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider preference="light">{element}</ThemeProvider>
      </SafeAreaProvider>,
    );
  });
  for (const label of press) {
    const button = find(root.container.toJSON(), label);
    if (!button) throw new Error(`no button: ${label}`);
    await act(async () => (button.props.onClick as (event: object) => void)({ nativeEvent: {}, persist: () => {}, stopPropagation: () => {} }));
  }
  const written = text(root.container.toJSON());
  await act(async () => root.unmount());
  return written;
}

beforeAll(async () => {
  jest.spyOn(console, 'error').mockImplementation((...args) => void problems.push(args.map(String).join(' ')));
  runMigrations();
  await applyLanguage('es');
  i18n.options.saveMissing = true;
  i18n.on('missingKey', (_languages, _namespace, key) => void problems.push(`missing: ${key}`));
  const city = saveTown();
  gameRepository.chooseStarter(258, 'Prueba', 1);
  const visited = cityRepository.cells(city).slice(0, 40).map(({ q, r }) => ({ q, r, at: 1 }));
  const met = { at: 1, level: 7, caught: true, isNew: true, place: 'Centro, Prueba', item: null, shiny: false };
  gameRepository.applyBatch(
    {
      id: 'b', partnerId: gameRepository.profile().partnerId, cityId: city, steps: 4_000, days: { '2026-12-21': 4_000 }, visited,
      encounters: [{ ...met, id: '1', species: 133 }, { ...met, id: '2', species: 16, caught: false, isNew: false, item: 'fire-stone', shiny: true }],
      trainers: [{ id: 't', at: 1, place: 'Centro, Prueba', terrain: 0, seed: 7, low: 3, high: 10 }],
      loot: ['potion', 'charcoal', 'x-attack', 'machine-24', 'nugget', 'persim-berry'].map((item, i) => ({ id: String(i), at: 1, item, place: '' })),
    },
    1,
  );
});
afterEach(() => expect(problems.splice(0)).toEqual([]));

describe.each(['es', 'en'])('in %s', (language) => {
  beforeAll(() => applyLanguage(language));
  const t = (key: string) => i18n.t(key);

  it('starts with the city and the first Pokémon', async () => {
    expect(await draw(<CityScreen />)).toContain(t('city.search'));
    expect(await draw(<StarterScreen />)).toContain('Treecko');
    expect(await draw(<AvatarScreen />, {}, [t('avatar.group.champion'), avatarName('wallace', language as 'es')])).toContain(i18n.t('starter.chooseName', { name: avatarName('wallace', language as 'es') }));
  });

  it('shows the partner, ready to evolve, and what appeared', async () => {
    const home = await draw(<HomeScreen />);
    for (const expected of ['Mudkip', t('pokemon.evolve'), 'Eevee', t('home.new'), 'Pidgey', t('pokemon.shiny'), 'Centro', avatarName(DEFAULT_AVATAR, language as 'es'), t('trainerCard.steps'), t('base.many')]) expect(home).toContain(expected);
  });

  it('shows the map and each zone', async () => {
    const map = await draw(<MapScreen />);
    for (const expected of ['Prueba', t('map.credit'), t('go.explore')]) expect(map).toContain(expected);
    const zones = await draw(<ZonesScreen />);
    for (const expected of ['Lago', 'Parque']) expect(zones).toContain(expected);
    for (const zone of [0, 1, 2]) expect(await draw(<ZoneScreen />, { zone })).toContain(t('terrain.residential'));
  });

  it('shows who there is to fight, and a battle', async () => {
    const battles = await draw(<BattlesScreen />);
    for (const expected of [t('trainer.title'), t('gym.title'), t('legendary.title'), '0/8', 'Centro, Prueba']) expect(battles).toContain(expected);
    const battle = await draw(<BattleScreen />, { kind: 'trainer', id: 't' });
    expect(battle).toContain(i18n.t('battle.challenge', { rival: t(`trainer.class.${trainerOpponent(gameRepository.challenges()[0]).look}`) }));
    for (const expected of ['fight', 'bag', 'switch', 'run']) expect(battle).toContain(t(`battle.${expected}`));
    // A legendary whose zone is not complete, and a trainer that does not exist.
    const { species } = cityRepository.landmarks(cityRepository.active()!.id)[0];
    expect(await draw(<BattleScreen />, { kind: 'legendary', species })).toContain(t('battle.gone'));
    expect(await draw(<BattleScreen />, { kind: 'trainer', id: 'nobody' })).toContain(t('battle.gone'));
  });

  it('sets up a secret base, decorates it and shows it', async () => {
    expect(await draw(<AvatarSettingScreen />)).toContain(t('avatar.group.team'));
    for (const { id } of baseRepository.list()) baseRepository.remove(id);
    expect(await draw(<BasesScreen />)).toContain(t('base.none'));
    await draw(<BasesScreen />, {}, [t('base.here')]);
    const [{ id }] = baseRepository.list();
    expect(await draw(<BasesScreen />)).toContain(t('base.youAreHere'));
    const desk = decorationOf('small-desk')![language as 'es'];
    const room = await draw(<BaseScreen />, { id }, [t('base.decorate'), `${desk}, ×1`, t('base.put')]);
    for (const expected of [desk, '1/16', t('home.heal')]) expect(room).toContain(expected);
    expect(baseRepository.placed(id)).toHaveLength(1);
    expect(await draw(<BaseScreen />, { id: 'none' })).toContain(t('base.gone'));
  });

  it('shows the Battle Tower, its shop and a battle in it', async () => {
    const tower = await draw(<TowerScreen />);
    for (const expected of [t('tower.trophies'), t('tower.shop'), t('tower.best')]) expect(tower).toContain(expected);
    expect(await draw(<BattleScreen />, { kind: 'tower' })).toContain(t('battle.fight'));
  });

  it('shows the boxes and the Pokédex', async () => {
    const boxes = await draw(<BoxesScreen />);
    for (const expected of ['1/20', t('boxes.touch')]) expect(boxes).toContain(expected);
    expect(await draw(<PokedexScreen />)).toContain('2/386');
    expect(await draw(<SpeciesScreen />, { id: 133 })).toContain('Eevee');
    const unknown = await draw(<SpeciesScreen />, { id: 150 });
    expect(unknown).toContain('???');
    expect(unknown).not.toContain('Mewtwo');
  });

  it('shows the bag, the shop and the attacks', async () => {
    // Each pocket holds its own.
    const pockets = ['potion', 'x-attack', 'charcoal', null, 'machine-24', 'nugget'];
    for (const [i, key] of pockets.entries()) {
      const bag = await draw(<BagScreen />, {}, Array<string>(i).fill(t('bag.nextPocket')));
      expect(bag).toContain(key ? itemName(key, language as 'es') : t('bag.pocket.stone'));
    }
    const chosen = await draw(<BagScreen />, {}, [`${itemName('potion', language as 'es')}, ×1`]);
    expect(chosen).toContain(t('bag.use'));
    expect(await draw(<ShopScreen />)).toContain(t('shop.title'));
    const moves = await draw(<MovesScreen />, { id: gameRepository.owned()[0].id });
    expect(moves).toContain(t('pokemon.nowKnows'));
  });

  it('says something of everything that happens in a battle, and of every item', async () => {
    const sources = ['battle', 'attack', 'effects'].map((name) => readFileSync(join(__dirname, `../src/domain/battle/${name}.ts`), 'utf8')).join('\n');
    const said = [...sources.matchAll(/tell\(fight, '([\w.]+)'/g), ...sources.matchAll(/(?:hurt|heal|cure|enter)\([^;\n]*, '([\w.]+)'(?:, \{[^}]*\}|, true)?\)/g)].map((found) => found[1]);
    const open = ['status.burn', 'status.toxic', 'weather.sand', 'weatherEnds.hail', 'fieldEnds.mist', 'stat.rise2', 'cannot.chosen', 'cannot.sealed', 'charges.air', 'buffets.hail', 'hurts.burn'];
    const known = said.filter((key) => key !== 'isHit');
    expect(known.length).toBeGreaterThan(100);
    for (const key of [...known, ...open]) expect(i18n.exists(`battle.log.${key}`) ? '' : key).toBe('');
    const About = () => {
      const items = useItemTexts();
      return allItems().map(({ key }) => <AppText key={key}>{items.about(key) || `nothing: ${key}`}</AppText>);
    };
    expect(await draw(<About />)).not.toContain('nothing');
  });

  it('shows one Pokémon and the moment it evolves', async () => {
    const id = gameRepository.owned()[1].id;
    expect(await draw(<PokemonScreen />, { id })).toContain(t('pokemon.makePartner'));
    expect(await draw(<PokemonScreen />, { id }, [t('pokemon.tab.skills')])).toContain(t('stat.speed'));
    expect(await draw(<PokemonScreen />, { id }, [t('pokemon.tab.moves')])).toContain(t('pokemon.changeMoves'));
    const state = (species: number, name: string) => ({ species, name, level: 16 });
    const change = { kind: 'level' as const, from: { ...state(258, 'Mudkip'), level: 15 }, to: state(258, 'Mudkip') };
    expect(await draw(<LevelUpOverlay change={change} onClose={() => {}} />)).toContain('Lv');
  });

  it('shows the settings', async () => {
    const settings = await draw(<SettingsScreen />);
    for (const expected of [t('settings.glyph'), t('settings.sprites'), t('settings.deleteAll'), 'Prueba']) expect(settings).toContain(expected);
    expect(await draw(<MeasurementScreen />)).toContain(t('measure.battery'));
  });
});
