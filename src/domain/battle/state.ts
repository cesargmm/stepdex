import type { PokemonType } from '@/domain/pokedex';
import type { Random } from '@/domain/random';

import type { StageKey } from './battledex';
import type { Ailment, Fighter, MoveSlot } from './fighter';

export type Side = 'mine' | 'foe';
export const TEAM_SIZE = 3;
export const other = (side: Side): Side => (side === 'mine' ? 'foe' : 'mine');
export type Weather = 'rain' | 'sun' | 'sand' | 'hail';

/** What lasts only while a Pokémon is out. Counts are turns left. */
export interface Stand {
  stages: Record<StageKey, number>;
  /** It has been out since the turn before: Fake Out no longer works. */
  settled: boolean;
  moved: boolean;
  fainted: boolean;
  confused: number;
  flinched: boolean;
  seeded: boolean;
  bound: number;
  love: boolean;
  trapped: boolean;
  rooted: boolean;
  nightmare: boolean;
  cursed: boolean;
  yawn: number;
  perish: number;
  taunted: number;
  tormented: boolean;
  disabled: { move: number; turns: number } | null;
  encore: { move: number; turns: number } | null;
  /** Health of the substitute. */
  doll: number;
  focused: boolean;
  /** Its next attack cannot miss. */
  aimed: number;
  charged: number;
  protecting: boolean;
  enduring: boolean;
  /** Protects in a row, each less likely. */
  guards: number;
  bonded: boolean;
  grudge: boolean;
  bouncing: boolean;
  snatching: boolean;
  imprisoning: boolean;
  raging: boolean;
  /** Seen through: neither evasion nor being a Ghost helps it. */
  exposed: boolean;
  small: boolean;
  curled: boolean;
  mudded: boolean;
  wet: boolean;
  onFire: boolean;
  loafing: boolean;
  recharging: boolean;
  /** Out of reach while its attack gets ready. */
  away: 'air' | 'ground' | 'water' | null;
  charging: number | null;
  /** An attack that goes on by itself. */
  locked: { move: number; turns: number; count: number } | null;
  bide: { turns: number; damage: number } | null;
  uproar: number;
  stock: number;
  cuts: number;
  /** What Choice Band leaves it with. */
  chosen: number | null;
  lastMove: number | null;
  /** What it was last hit by, for Mirror Move, Conversion 2, Counter... */
  hitBy: number | null;
  taken: { physical: number; special: number };
  /** As it was before Transform, Mimic, Skill Swap...: what it goes back to. */
  original: Pick<Fighter, 'types' | 'ability' | 'moves' | 'stats' | 'weight'> | null;
  /** Drawn as this species. */
  looks: number | null;
  /** What it last used up. */
  spent: string | null;
}

/** What is on one side of the field, whoever is out. */
export interface Field {
  reflect: number;
  screen: number;
  mist: number;
  safeguard: number;
  spikes: number;
  wish: { turns: number; hp: number } | null;
  doom: { turns: number; damage: number; move: number } | null;
}

/** A battle between two teams, one fighter of each at a time. Never changed from outside: each turn gives a new one. */
export interface Battle {
  mine: Fighter[];
  foe: Fighter[];
  /** Position of who is out on each side. */
  out: Record<Side, number>;
  stand: Record<Side, Stand>;
  field: Record<Side, Field>;
  weather: { kind: Weather; turns: number } | null;
  /** Mine has fainted: nothing goes on until another takes its place. */
  mustSwitch: boolean;
  winner: Side | null;
  /** Of the rival: how many times it can heal who is out. */
  potions: number;
  turn: number;
}

/** What the screen says, and how things stand when it does. */
export interface Frame {
  /** Under `battle.log` in the texts. */
  key: string;
  side?: Side;
  species?: number;
  move?: number;
  item?: string;
  ability?: string;
  stat?: StageKey;
  type?: PokemonType;
  hits?: number;
  /** Who gets hurt, to shake it. */
  hit?: Side;
  view: View;
}
export type Glance = Pick<Fighter, 'species' | 'level' | 'shiny' | 'hp' | 'status'> & { full: number };
export interface View {
  mine: Glance[];
  foe: Glance[];
  out: Record<Side, number>;
  weather: Weather | null;
  doll: Record<Side, boolean>;
}

/** A turn being played: the battle is a copy of its own, and changes as it goes. */
export interface Fight {
  battle: Battle;
  random: Random;
  frames: Frame[];
}

export const newStand = (): Stand => ({
  stages: { attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0, accuracy: 0, evasion: 0 },
  settled: false, moved: false, fainted: false, confused: 0, flinched: false, seeded: false, bound: 0, love: false, trapped: false, rooted: false, nightmare: false,
  cursed: false, yawn: 0, perish: 0, taunted: 0, tormented: false, disabled: null, encore: null, doll: 0, focused: false, aimed: 0, charged: 0, protecting: false,
  enduring: false, guards: 0, bonded: false, grudge: false, bouncing: false, snatching: false, imprisoning: false, raging: false, exposed: false, small: false, curled: false,
  mudded: false, wet: false, onFire: false, loafing: false, recharging: false, away: null, charging: null, locked: null, bide: null, uproar: 0, stock: 0, cuts: 0,
  chosen: null, lastMove: null, hitBy: null, taken: { physical: 0, special: 0 }, original: null, looks: null, spent: null,
});
const newField = (): Field => ({ reflect: 0, screen: 0, mist: 0, safeguard: 0, spikes: 0, wish: null, doom: null });

export const active = (battle: Battle, side: Side): Fighter => battle[side][battle.out[side]];
export const isOver = (battle: Battle): boolean => battle.winner !== null;

export const emptyBattle = (mine: readonly Fighter[], foe: readonly Fighter[], potions = 0): Battle => {
  const copy = JSON.parse(JSON.stringify({ mine: mine.slice(0, TEAM_SIZE), foe })) as Pick<Battle, 'mine' | 'foe'>;
  return {
    ...copy,
    out: { mine: Math.max(0, copy.mine.findIndex(({ hp }) => hp > 0)), foe: 0 },
    stand: { mine: newStand(), foe: newStand() },
    field: { mine: newField(), foe: newField() },
    weather: null,
    mustSwitch: false,
    winner: null,
    potions,
    turn: 0,
  };
};

export function viewOf({ mine, foe, out, weather, stand }: Battle): View {
  const glance = (side: Side) => (one: Fighter, i: number): Glance => ({
    species: (i === out[side] ? stand[side].looks : null) ?? one.species, level: one.level, shiny: one.shiny, hp: one.hp, status: one.status, full: one.stats.hp,
  });
  return { mine: mine.map(glance('mine')), foe: foe.map(glance('foe')), out: { ...out }, weather: weather?.kind ?? null, doll: { mine: stand.mine.doll > 0, foe: stand.foe.doll > 0 } };
}

export const tell = ({ battle, frames }: Fight, key: string, more: Omit<Frame, 'key' | 'view'> = {}): void => {
  const species = more.side && more.species === undefined ? viewOf(battle)[more.side][battle.out[more.side]].species : more.species;
  frames.push({ key, ...more, species, view: viewOf(battle) });
};

const has = (fighter: Fighter, ...abilities: string[]): boolean => abilities.includes(fighter.ability);
export const able = (battle: Battle, side: Side, ...abilities: string[]): boolean => has(active(battle, side), ...abilities);
export const holds = (battle: Battle, side: Side, ...items: string[]): boolean => items.includes(active(battle, side).item ?? '');

/** The weather, unless someone out there makes it not matter. */
export const weatherOf = (battle: Battle): Weather | null =>
  battle.weather && !(['mine', 'foe'] as const).some((side) => active(battle, side).hp > 0 && able(battle, side, 'cloud-nine', 'air-lock')) ? battle.weather.kind : null;

/** Something of who is out changes until it leaves. */
export function become(battle: Battle, side: Side, changes: Partial<NonNullable<Stand['original']>>): void {
  const [one, stand] = [active(battle, side), battle.stand[side]];
  stand.original ??= { types: one.types, ability: one.ability, moves: one.moves, stats: one.stats, weight: one.weight };
  Object.assign(one, changes);
}

/** Back to what it is. The points its own attacks spent stay spent. */
export function restore(battle: Battle, side: Side): void {
  const [one, { original }] = [active(battle, side), battle.stand[side]];
  if (!original) return;
  const spent = new Map(one.moves.map((slot: MoveSlot) => [slot.move, slot.pp]));
  const same = one.moves.length === original.moves.length && battle.stand[side].looks === null;
  Object.assign(one, original, {
    moves: original.moves.map((slot) => ({ ...slot, pp: same ? Math.min(slot.pp, spent.get(slot.move) ?? slot.pp) : slot.pp })),
  });
}
export type { Ailment };
