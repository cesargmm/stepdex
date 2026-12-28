import { MACHINES, move, Stat, StageKey } from '@/domain/battle/battledex';
import type { Ailment, Fighter } from '@/domain/battle/fighter';
import { PokemonType, STONES } from '@/domain/pokedex';

export type Pocket = 'medicine' | 'battle' | 'held' | 'stone' | 'machine' | 'treasure';

/** What using it on a Pokémon does. */
export interface Remedy {
  /** Points of health; 1 or less is a share of all of it. */
  hp?: number;
  /** Brings back one that has fainted, and only that. */
  revives?: boolean;
  cures?: readonly Ailment[] | 'all';
  /** Points for one attack, or for all of them. */
  pp?: number;
  everyMove?: boolean;
  /** One more level. */
  level?: boolean;
}
export interface Item {
  key: string;
  pocket: Pocket;
  /** What the shop asks; it gives half. 0: not on sale. */
  price: number;
  /** Badges from which the shop has it. */
  badges: number;
  remedy?: Remedy;
  /** In a battle, on who is out. */
  boost?: StageKey | 'critical' | 'mist';
  machine?: number;
  /** Eaten or used up by itself, once, by who carries it. */
  berry?: boolean;
}

const item = (key: string, pocket: Pocket, price: number, more: Partial<Item> = {}): Item => ({ key, pocket, price, badges: 0, ...more });
const medicine = (key: string, price: number, remedy: Remedy, badges = 0) => item(key, 'medicine', price, { remedy, badges });
const held = (key: string, price: number, badges = 0) => item(key, 'held', price, { badges });
const berry = (key: string, price: number, remedy?: Remedy) => item(key, 'held', price, { berry: true, remedy });
const POISONS: Ailment[] = ['poison', 'toxic'];

/** Which type each of these makes a tenth stronger. */
export const TYPE_ITEMS: Record<string, PokemonType> = {
  'silk-scarf': 'normal', charcoal: 'fire', 'mystic-water': 'water', 'miracle-seed': 'grass', magnet: 'electric', 'never-melt-ice': 'ice', 'black-belt': 'fighting',
  'poison-barb': 'poison', 'soft-sand': 'ground', 'sharp-beak': 'flying', 'twisted-spoon': 'psychic', 'silver-powder': 'bug', 'hard-stone': 'rock', 'spell-tag': 'ghost',
  'dragon-fang': 'dragon', 'black-glasses': 'dark', 'metal-coat': 'steel',
};

/** Emerald's price for a machine, by how much it changes a battle. */
function machinePrice(id: number): number {
  const { power } = move(id);
  return power >= 110 ? 5_500 : power >= 80 ? 4_000 : power >= 60 ? 3_000 : 2_000;
}

const ALL: readonly Item[] = [
  medicine('potion', 300, { hp: 20 }),
  medicine('super-potion', 700, { hp: 50 }, 1),
  medicine('hyper-potion', 1_200, { hp: 200 }, 3),
  medicine('max-potion', 2_500, { hp: 1 }, 5),
  medicine('full-restore', 3_000, { hp: 1, cures: 'all' }, 7),
  medicine('antidote', 100, { cures: POISONS }),
  medicine('paralyze-heal', 200, { cures: ['paralysis'] }),
  medicine('awakening', 250, { cures: ['sleep'] }),
  medicine('burn-heal', 250, { cures: ['burn'] }),
  medicine('ice-heal', 250, { cures: ['freeze'] }),
  medicine('full-heal', 600, { cures: 'all' }, 4),
  medicine('revive', 1_500, { revives: true, hp: 0.5 }, 2),
  medicine('max-revive', 0, { revives: true, hp: 1 }),
  medicine('ether', 1_200, { pp: 10 }, 2),
  medicine('max-ether', 0, { pp: 99 }),
  medicine('elixir', 3_000, { pp: 10, everyMove: true }, 5),
  medicine('rare-candy', 0, { level: true }),
  item('x-attack', 'battle', 500, { boost: 'attack' }),
  item('x-defend', 'battle', 550, { boost: 'defense' }),
  item('x-speed', 'battle', 350, { boost: 'speed' }),
  item('x-special', 'battle', 350, { boost: 'spAttack' }),
  item('x-accuracy', 'battle', 950, { boost: 'accuracy' }),
  item('dire-hit', 'battle', 650, { boost: 'critical' }),
  item('guard-spec', 'battle', 700, { boost: 'mist' }),
  berry('oran-berry', 80, { hp: 10 }),
  berry('sitrus-berry', 500, { hp: 30 }),
  berry('cheri-berry', 80, { cures: ['paralysis'] }),
  berry('chesto-berry', 80, { cures: ['sleep'] }),
  berry('pecha-berry', 80, { cures: POISONS }),
  berry('rawst-berry', 80, { cures: ['burn'] }),
  berry('aspear-berry', 80, { cures: ['freeze'] }),
  berry('persim-berry', 80),
  berry('lum-berry', 1_000, { cures: 'all' }),
  berry('leppa-berry', 400, { pp: 10 }),
  berry('white-herb', 1_000),
  berry('mental-herb', 1_000),
  berry('liechi-berry', 0), berry('ganlon-berry', 0), berry('salac-berry', 0), berry('petaya-berry', 0), berry('apicot-berry', 0), berry('lansat-berry', 0),
  ...Object.keys(TYPE_ITEMS).map((key) => held(key, 4_000, 1)),
  held('quick-claw', 6_000, 2),
  held('bright-powder', 6_000, 2),
  held('kings-rock', 6_000, 3),
  held('scope-lens', 6_000, 3),
  held('focus-band', 6_000, 3),
  held('shell-bell', 8_000, 4),
  held('amulet-coin', 8_000, 4),
  held('leftovers', 12_000, 5),
  held('choice-band', 15_000, 6),
  held('lucky-egg', 0),
  held('light-ball', 0), held('thick-club', 0), held('lucky-punch', 0), held('stick', 0), held('metal-powder', 0),
  ...STONES.map((key) => item(key, 'stone', 6_000, { badges: 2 })),
  item('nugget', 'treasure', 0), item('star-piece', 'treasure', 0), item('big-pearl', 'treasure', 0), item('pearl', 'treasure', 0), item('stardust', 'treasure', 0),
  ...[...MACHINES].map(([number, id]) => item(`machine-${number}`, 'machine', machinePrice(id), { machine: number, badges: Math.min(7, Math.floor(move(id).power / 20)) })),
];
const BY_KEY = new Map(ALL.map((one) => [one.key, one]));

/** What a shop pays for what it does not sell. */
const WORTH: Record<string, number> = {
  nugget: 5_000, 'star-piece': 4_900, 'big-pearl': 3_750, stardust: 1_000, pearl: 700, 'rare-candy': 2_400, 'max-revive': 2_000, 'max-ether': 1_000, 'lucky-egg': 5_000,
};
const LEAST_WORTH = 1_000;

export const allItems = (): readonly Item[] => ALL;
export const itemOf = (key: string): Item | undefined => BY_KEY.get(key);
export const sellPrice = ({ key, price }: Item): number => (price > 0 ? Math.floor(price / 2) : (WORTH[key] ?? LEAST_WORTH));
/** What a shop has for someone with so many badges. */
export const onSale = (badges: number): Item[] => ALL.filter((one) => one.price > 0 && one.badges <= badges);
/** What a Pokémon can carry. */
export const canHold = ({ pocket }: Item): boolean => pocket === 'held';
/** The drawing of an item: machines go by the type of their attack. */
export const pictureOf = (key: string): string => {
  const number = itemOf(key)?.machine;
  return number === undefined ? key : `${number > 100 ? 'hm' : 'tm'}-${move(MACHINES.get(number) as number).type}`;
};

type Patient = Pick<Fighter, 'hp' | 'status' | 'count' | 'moves' | 'stats' | 'level'>;

/**
 * Uses a remedy on a Pokémon: how it is left, or null if it would do nothing. `slot` is the attack that gets the
 * points; without it, the one that needs them most. Rare candies are not for here: they change its level.
 */
export function treat<T extends Patient>(patient: T, remedy: Remedy, slot?: number): T | null {
  const { hp: heal = 0, revives = false, cures, pp = 0, everyMove = false } = remedy;
  if (revives !== (patient.hp === 0)) return null;
  const full = patient.stats.hp;
  const hp = heal > 0 ? Math.min(full, patient.hp + Math.max(1, Math.floor(heal <= 1 ? full * heal : heal))) : patient.hp;
  const cured = patient.status !== null && (cures === 'all' || cures?.includes(patient.status) === true);
  let { moves } = patient;
  if (pp > 0) {
    const lacks = moves.map((one) => move(one.move).pp - one.pp);
    const chosen = slot ?? lacks.indexOf(Math.max(...lacks));
    moves = moves.map((one, i) => (everyMove || i === chosen ? { ...one, pp: Math.min(move(one.move).pp, one.pp + pp) } : one));
  }
  const refilled = moves.some((one, i) => one.pp !== patient.moves[i].pp);
  if (hp === patient.hp && !cured && !refilled) return null;
  return { ...patient, hp, moves, ...(cured || revives ? { status: null, count: 0 } : {}) };
}

/** Which species an item is only good for, to say so. */
export const ONLY_FOR: Record<string, readonly number[]> = { 'light-ball': [25], 'thick-club': [104, 105], 'lucky-punch': [113], stick: [83], 'metal-powder': [132] };
/** Which stat a pinch berry raises. */
export const PINCH: Record<string, Stat | 'critical'> = {
  'liechi-berry': 'attack', 'ganlon-berry': 'defense', 'salac-berry': 'speed', 'petaya-berry': 'spAttack', 'apicot-berry': 'spDefense', 'lansat-berry': 'critical',
};
