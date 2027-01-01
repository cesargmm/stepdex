// Where the sprites come from, pinned to a commit so every build bundles the same files.
import { readFileSync } from 'node:fs';

export const POKEEMERALD = 'https://raw.githubusercontent.com/pret/pokeemerald/6794a61d4d2d1efdc5a8002bd0fd05ac2a06f516';
export const POKEAPI_SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites';
export const POKEAPI_GRAPHQL = 'https://graphql.pokeapi.co/v1beta2';

/** The last species of Generation III. */
export const MAX_DEX = 386;

/** The front sprites bundled for each generation: one game of each, with a transparent background. */
export const GENERATIONS = [
  { dir: 'gen1', source: 'generation-i/yellow/transparent', last: 151 },
  { dir: 'gen2', source: 'generation-ii/crystal/transparent', last: 251 },
  { dir: 'gen3', source: 'generation-iii/emerald', last: 386 },
];
/** The other drawings: shiny ones (there were none in the first generation) and backs, for battles. */
export const EXTRA_DRAWINGS = [
  { dir: 'gen2shiny', source: 'generation-ii/crystal/transparent/shiny', last: 251 },
  { dir: 'gen3shiny', source: 'generation-iii/emerald/shiny', last: 386 },
  { dir: 'back', source: 'generation-iii/ruby-sapphire/back', last: 386 },
  { dir: 'backshiny', source: 'generation-iii/ruby-sapphire/back/shiny', last: 386 },
];

const POKEFIRERED = 'https://raw.githubusercontent.com/pret/pokefirered/ce6406d8c2eaf46d543c8a2606de0c3cb1951982';
const POKECRYSTAL = 'https://raw.githubusercontent.com/pret/pokecrystal/cd787f948bdf0d9b3ecf63912e98511fe5c96d66';
const trainers = (keys, url) => keys.map((key) => ({ key, url: url(key.replaceAll('-', '_')) }));
/** Gym leaders, each from a game of its region, and the trainers met while walking, from Emerald. */
export const TRAINERS = [
  ...trainers(['brock', 'misty', 'lt-surge', 'erika', 'koga', 'sabrina', 'blaine', 'giovanni'], (name) => `${POKEFIRERED}/graphics/trainers/front_pics/leader_${name}_front_pic.png`),
  ...trainers(['falkner', 'bugsy', 'whitney', 'morty', 'chuck', 'jasmine', 'pryce', 'clair'], (name) => `${POKECRYSTAL}/gfx/trainers/${name}.png`),
  ...trainers(['roxanne', 'brawly', 'wattson', 'flannery', 'norman', 'winona', 'tate-and-liza', 'juan'], (name) => `${POKEEMERALD}/graphics/trainers/front_pics/leader_${name}.png`),
  ...trainers(
    [
      'youngster', 'lass', 'pokefan-m', 'collector', 'beauty', 'gentleman', 'guitarist', 'black-belt', 'bug-catcher', 'camper', 'picnicker', 'pokemon-ranger-f',
      'bird-keeper', 'fisherman', 'sailor', 'hiker', 'ruin-maniac', 'battle-girl', 'cooltrainer-m', 'psychic-m', 'school-kid-f', 'hex-maniac',
    ],
    (name) => `${POKEEMERALD}/graphics/trainers/front_pics/${name}.png`,
  ),
];

/**
 * Emerald's box backgrounds, in the order of src/domain/boxes.ts, and how many tiles of each
 * frame's drawing the game uses (graphics_file_rules.mk): the pattern's tiles are numbered after them.
 */
export const WALLPAPER_FRAME_TILES = {
  forest: 55, city: 52, desert: Infinity, savanna: 45, crag: 49, volcano: 56, snow: 57, cave: 55,
  beach: 46, seafloor: 54, river: 51, sky: 45, polkadot: 54, pokecenter: 35, machine: 33, plain: 18,
};
export const WALLPAPERS = Object.keys(WALLPAPER_FRAME_TILES);

/** Who the user can be (src/domain/avatars.json): every trainer's drawing, and who of Emerald's people walks for each. Only these were drawn from behind too. */
const AVATAR_LIST = JSON.parse(readFileSync(new URL('../../src/domain/avatars.json', import.meta.url), 'utf8'));
const WITH_BACK = ['brendan', 'may', 'brendan_rs', 'may_rs', 'red', 'leaf', 'wally', 'steven'];
export const AVATARS = AVATAR_LIST.map(({ key, front, walk }) => ({
  key,
  walker: walk.replaceAll('/', '-').replaceAll('_', '-'),
  front: `${POKEEMERALD}/graphics/trainers/front_pics/${front}.png`,
  back: WITH_BACK.includes(front) ? `${POKEEMERALD}/graphics/trainers/back_pics/${front}.png` : null,
  walk: `${POKEEMERALD}/graphics/object_events/pics/people/${walk}.png`,
}));

/** The rooms of the secret bases and what goes in them (src/domain/base): which blocks of Emerald's maps make each one. */
export const ROOMS = JSON.parse(readFileSync(new URL('../../src/domain/base/rooms.json', import.meta.url), 'utf8'));
export const DECORATIONS = JSON.parse(readFileSync(new URL('../../src/domain/base/decorations.json', import.meta.url), 'utf8'));
const PALETTE_FILES = Array.from({ length: 16 }, (_, i) => `${String(i).padStart(2, '0')}.pal`);
const tileset = (path, name, blocks = true) => [
  [`data/tilesets/${path}/tiles.png`, `${name}-tiles.png`],
  ...(blocks ? [[`data/tilesets/${path}/metatiles.bin`, `${name}-metatiles.bin`]] : []),
  ...PALETTE_FILES.map((file) => [`data/tilesets/${path}/palettes/${file}`, `${name}-${file}`]),
];
/** The Battle Tower stands on this map, in its blocks from the left and the top. */
export const TOWER = { map: 'BattleFrontier_OutsideEast', columns: 72, left: 9, top: 3, width: 15, height: 12 };
/** Files of Emerald's maps → what they are called under sprites-src/maps. */
export const MAP_FILES = [
  ...tileset('primary/secret_base', 'base'),
  ['data/tilesets/secondary/secret_base/metatiles.bin', 'room-metatiles.bin'],
  ...ROOMS.flatMap(({ key, tileset: folder, layout }) => [...tileset(`secondary/secret_base/${folder}`, `room-${key}`, false), [`data/layouts/${layout}/map.bin`, `room-${key}-map.bin`]]),
  ...tileset('primary/general', 'general'),
  ...tileset('secondary/battle_frontier_outside_east', 'frontier'),
  [`data/layouts/${TOWER.map}/map.bin`, 'frontier-map.bin'],
  ...DECORATIONS.flatMap(({ key, picture }) => (picture ? [[`graphics/object_events/pics/${picture}.png`, `${key}.png`]] : [])),
].map(([from, to]) => [`${POKEEMERALD}/${from}`, `maps/${to}`]);

/** Emerald's battlefields: the drawing's folder and the palette it is painted with. */
export const FIELDS = {
  'tall-grass': ['tall_grass', 'palette'], 'long-grass': ['long_grass', 'palette'], sand: ['sand', 'palette'], rock: ['rock', 'palette'], cave: ['cave', 'palette'],
  pond: ['pond_water', 'palette'], building: ['building', 'palette'], gym: ['building', 'gym'],
};

/** Everything else of Emerald's screens, by its path under graphics/. */
export const INTERFACE = [
  'battle_interface/healthbox_singles_opponent.png', 'battle_interface/healthbox_singles_player.png', 'battle_interface/ball_display.png',
  'bag/bag_male.png', 'bag/bag_female.png', 'pokemon_storage/hand_cursor.png', 'fonts/latin_normal.png',
];

/** The folder of a species in Emerald's graphics, from its name in the Pokédex. */
const ODD_FOLDERS = { 29: 'nidoran_f', 32: 'nidoran_m', 122: 'mr_mime', 201: 'unown/a', 250: 'ho_oh' };
export const iconUrl = (id, name) => `${POKEEMERALD}/graphics/pokemon/${ODD_FOLDERS[id] ?? name.toLowerCase().replace(/[^a-z0-9]/g, '')}/icon.png`;
