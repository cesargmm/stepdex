import type { Terrain } from '@/domain/city/terrain';

import decorations from './decorations.json';
import rooms from './rooms.json';

/** What goes in a secret base, and where. Sizes and places are in Emerald's blocks. */
export const DECORATION_KINDS = ['desk', 'chair', 'plant', 'ornament', 'mat', 'poster', 'doll', 'cushion'] as const;
export type DecorationKind = (typeof DECORATION_KINDS)[number];
export interface Decoration {
  key: string;
  kind: DecorationKind;
  width: number;
  height: number;
  /** How many of its rows, from the bottom, are on the floor: what is above may hide the wall. */
  foot: number;
  /** In the game's shops. 0: only won. */
  price: number;
  en: string;
  es: string;
}
export const DECORATIONS = decorations as readonly Decoration[];
const BY_KEY = new Map(DECORATIONS.map((one) => [one.key, one]));
export const decorationOf = (key: string): Decoration | undefined => BY_KEY.get(key);

/** `w` is the wall that faces the room, for posters; `#` what nothing can go on. */
export interface Room {
  key: string;
  rows: readonly string[];
}
const ROOMS = new Map((rooms as readonly Room[]).map((room) => [room.key, room]));
const ROOM_OF: Record<Terrain, string> = {
  residential: 'brown', commercial: 'yellow', industrial: 'red', park: 'shrub', forest: 'tree', water: 'blue', mountain: 'red', sports: 'shrub', culture: 'yellow', cemetery: 'blue',
};
export const roomFor = (terrain: Terrain): string => ROOM_OF[terrain];
export const roomOf = (key: string): Room => ROOMS.get(key) ?? (ROOMS.get('brown') as Room);
/** In front of the door, where the user stands: the same in every room. */
export const ENTRANCE = { x: 5, y: 7 };
/** As in the game. */
export const MOST_PLACED = 16;

/** (x, y) is the top left corner. */
export interface Placed {
  key: string;
  x: number;
  y: number;
}
/** What is under goes first: the mats, the furniture, and then what can sit on it. */
const LAYER: Record<DecorationKind, number> = { mat: 0, poster: 1, desk: 1, chair: 1, plant: 1, ornament: 1, doll: 2, cushion: 2 };

/** The blocks it stands on. */
function footprint({ key, x, y }: Placed): [x: number, y: number][] {
  const what = decorationOf(key);
  if (!what) return [];
  const top = y + what.height - what.foot;
  return Array.from({ length: what.foot * what.width }, (_, i) => [x + (i % what.width), top + Math.floor(i / what.width)]);
}

/** Whether something fits there with what the room already has. Dolls and cushions can go on tables. */
export function fits(room: Room, placed: readonly Placed[], one: Placed): boolean {
  const what = decorationOf(one.key);
  if (!what) return false;
  const ground = what.kind === 'poster' ? 'w' : '.';
  const mine = footprint(one);
  if (!mine.every(([x, y]) => room.rows[y]?.[x] === ground)) return false;
  // The way in stays clear: only a mat can be there.
  if (what.kind !== 'mat' && mine.some(([x, y]) => x === ENTRANCE.x && y === ENTRANCE.y)) return false;
  return placed.every((other) => {
    const its = decorationOf(other.key);
    if (!its) return true;
    const apart = !footprint(other).some(([x, y]) => mine.some(([a, b]) => a === x && b === y));
    if (apart || its.kind === 'mat' !== (what.kind === 'mat')) return true;
    return LAYER[its.kind] !== LAYER[what.kind] && (its.kind === 'desk' || what.kind === 'desk');
  });
}

/** In the order to draw them: what is nearer hides what is behind, and what sits on a table goes after it. */
export function inOrder<T extends Placed>(placed: readonly T[]): T[] {
  const bottom = (one: Placed) => one.y + (decorationOf(one.key)?.height ?? 0);
  const depth = (one: T): number => {
    const kind = decorationOf(one.key)?.kind;
    if (kind === 'mat') return -1;
    const mine = footprint(one);
    const table = placed.find((other) => other !== one && decorationOf(other.key)?.kind === 'desk' && footprint(other).some(([x, y]) => mine.some(([p, q]) => p === x && q === y)));
    return table && kind !== 'desk' ? bottom(table) + 0.5 : bottom(one);
  };
  return placed.map((one) => ({ one, at: depth(one) })).sort((a, b) => a.at - b.at).map(({ one }) => one);
}

/** What the first base comes with. */
export const WELCOME = ['small-desk', 'small-chair', 'round-cushion', 'pretty-flowers', 'ball-poster'];
