import { MACHINES, move } from '@/domain/battle/battledex';
import { Ailment, Fighter, fighter, learntBy, machinesFor, MOVE_SLOTS, movesOf, MoveSlot } from '@/domain/battle/fighter';
import type { OwnedPokemon } from '@/domain/models';

import { levelOf } from './levels';

/** How a Pokémon is between battles: its attacks and their points, its health, its state. */

/** Every so many steps everyone gets this much better: five thousand leave them like new. */
export const REST_STEPS = 500;
export const REST_SHARE = 0.1;
/** Coins for each step. */
export const PAY_PER_STEP = 0.5;

const full = (id: number): MoveSlot => ({ move: id, pp: move(id).pp });

/** Its attacks. Until someone chooses them, the best it knows at its level, with the points it has spent. */
export function attacksOf({ species, exp, moves, choseMoves }: OwnedPokemon): MoveSlot[] {
  const saved = (moves ?? []).map(([id, pp]): MoveSlot => ({ move: id, pp }));
  if (choseMoves && saved.length > 0) return saved;
  const best = movesOf(species, levelOf(species, exp)).map(({ id }) => id);
  const fresh = best.filter((id) => !saved.some((slot) => slot.move === id)).map(full);
  // In the order they had: a new one takes the place of the one it leaves out.
  const kept = saved.flatMap((slot) => (best.includes(slot.move) ? slot : (fresh.shift() ?? [])));
  return [...kept, ...fresh];
}

export const fighterOf = (mine: OwnedPokemon): Fighter =>
  fighter(mine.species, levelOf(mine.species, mine.exp), {
    shiny: mine.shiny, personality: mine.personality, moves: attacksOf(mine), hp: mine.hp, status: mine.status as Ailment | null, item: mine.item,
  });

export type Condition = Pick<OwnedPokemon, 'moves' | 'hp' | 'status'>;

/** What to keep of how a fighter is left. */
export const conditionOf = ({ moves, hp, stats, status }: Pick<Fighter, 'moves' | 'hp' | 'stats' | 'status'>): Condition => ({
  moves: moves.map((slot) => [slot.move, slot.pp]),
  hp: hp >= stats.hp ? null : hp,
  // As in the games, it stops getting worse once the battle is over.
  status: status === 'toxic' ? 'poison' : status,
});

export const isHurt = (one: Fighter): boolean => one.hp < one.stats.hp || one.status !== null || one.moves.some((slot) => slot.pp < move(slot.move).pp);

export function healed(one: Fighter): Fighter {
  return { ...one, hp: one.stats.hp, status: null, moves: one.moves.map((slot) => full(slot.move)) };
}

/** After some stretches of REST_STEPS. */
export function rested(one: Fighter, times: number): Fighter {
  const share = Math.min(1, REST_SHARE * times);
  return {
    ...one,
    hp: Math.min(one.stats.hp, one.hp + Math.ceil(one.stats.hp * share)),
    status: null,
    moves: one.moves.map((slot) => ({ ...slot, pp: Math.min(move(slot.move).pp, slot.pp + Math.ceil(move(slot.move).pp * share)) })),
  };
}

export interface Lesson {
  move: number;
  /** The machine that teaches it, or null if it learnt it growing up. */
  machine: number | null;
}

/** What it could use instead of one of its attacks: everything it has learnt so far, and what the machines in the bag teach. */
export function lessonsFor(mine: OwnedPokemon, machines: readonly number[]): { learnt: Lesson[]; taught: Lesson[] } {
  const known = new Set(attacksOf(mine).map((slot) => slot.move));
  const learnt = learntBy(mine.species, levelOf(mine.species, mine.exp)).filter((id) => !known.has(id)).reverse();
  const taught = machines.flatMap((machine): Lesson[] => {
    const id = MACHINES.get(machine);
    return id !== undefined && machinesFor(mine.species).includes(machine) && !known.has(id) && !learnt.includes(id) ? [{ move: id, machine }] : [];
  });
  return { learnt: learnt.map((id) => ({ move: id, machine: null })), taught };
}

/** Its attacks with another one in that place, or at the end if there is room. */
export const withAttack = (slots: readonly MoveSlot[], id: number, place: number): MoveSlot[] =>
  place >= slots.length && slots.length < MOVE_SLOTS ? [...slots, full(id)] : slots.map((slot, i) => (i === place ? full(id) : slot));
