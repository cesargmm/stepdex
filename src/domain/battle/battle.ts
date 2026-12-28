import { itemOf, treat } from '@/domain/game/items';
import type { Random } from '@/domain/random';

import { attack, blocked, bound, enter } from './attack';
import { move, StageKey } from './battledex';
import { matchup, speedOf } from './damage';
import { adapt, afflict, arrive, confuse, cure, eat, faint, heal, hurt, share, shift } from './effects';
import { expYield, Fighter } from './fighter';
import { chooseAttack, wantsPotion } from './rival';
import { able, active, Battle, emptyBattle, Fight, Frame, holds, other, restore, Side, tell, weatherOf } from './state';

export { blocked, bound } from './attack';
export { active, isOver, TEAM_SIZE, viewOf } from './state';
export type { Battle, Frame, Glance, Side, View } from './state';

export type Action =
  | { kind: 'attack'; move: number | null }
  | { kind: 'switch'; to: number }
  /** `to` is one of the team; `slot`, one of its attacks. */
  | { kind: 'item'; item: string; to: number; slot?: number };

export interface Turn {
  battle: Battle;
  frames: Frame[];
}

const SIDES: readonly Side[] = ['mine', 'foe'];
const PURSUIT = 129;
const PRIORITY_OF_NOTHING = 0;

export function startBattle(mine: readonly Fighter[], foe: readonly Fighter[], random: Random, potions = 0): Turn {
  const fight: Fight = { battle: emptyBattle(mine, foe, potions), random, frames: [] };
  const order = speedOf(fight.battle, 'mine') >= speedOf(fight.battle, 'foe') ? SIDES : [...SIDES].reverse();
  for (const side of order) arrive(fight, side);
  settle(fight);
  return { battle: fight.battle, frames: fight.frames };
}

/** Why the one that is out cannot leave, or null. */
export function heldBy(battle: Battle): string | null {
  if (battle.mustSwitch) return null;
  const [one, stand] = [active(battle, 'mine'), battle.stand.mine];
  if (bound(battle, 'mine') !== null) return 'busy';
  if (stand.trapped || stand.bound > 0 || stand.rooted) return 'trapped';
  const grounded = !one.types.includes('flying') && !able(battle, 'mine', 'levitate');
  const caught =
    (able(battle, 'foe', 'shadow-tag') && !able(battle, 'mine', 'shadow-tag')) ||
    (able(battle, 'foe', 'arena-trap') && grounded) ||
    (able(battle, 'foe', 'magnet-pull') && one.types.includes('steel'));
  return caught ? 'trapped' : null;
}

export const canSwitchTo = (battle: Battle, index: number): boolean =>
  index !== battle.out.mine && (battle.mine[index]?.hp ?? 0) > 0 && heldBy(battle) === null;

/** Whether an item would do something now. */
export function canUse(battle: Battle, item: string, to: number, slot?: number): boolean {
  const { remedy, boost } = itemOf(item) ?? {};
  if (battle.winner || battle.mustSwitch || bound(battle, 'mine') !== null) return false;
  const stand = battle.stand.mine;
  if (boost === 'critical') return !stand.focused;
  if (boost === 'mist') return battle.field.mine.mist === 0;
  if (boost) return stand.stages[boost] < 6;
  const patient = battle.mine[to];
  return remedy !== undefined && !remedy.level && patient !== undefined && treat(patient, remedy, slot) !== null;
}

function useItem(fight: Fight, { item, to, slot }: Extract<Action, { kind: 'item' }>): void {
  const { battle } = fight;
  const { remedy, boost } = itemOf(item) ?? {};
  const patient = battle.mine[to];
  tell(fight, 'item', { item });
  if (boost === 'critical') {
    battle.stand.mine.focused = true;
    tell(fight, 'focuses', { side: 'mine' });
  } else if (boost === 'mist') {
    battle.field.mine.mist = 5;
    tell(fight, 'field.mist', { side: 'mine' });
  } else if (boost) shift(fight, 'mine', boost as StageKey, 1);
  else if (remedy) {
    Object.assign(patient, treat(patient, remedy, slot));
    tell(fight, 'better', { side: 'mine', species: patient.species });
  }
}

function potion(fight: Fight): void {
  const { battle } = fight;
  const foe = active(battle, 'foe');
  const item = foe.level < 20 ? 'super-potion' : foe.level < 40 ? 'hyper-potion' : 'full-restore';
  battle.potions -= 1;
  tell(fight, 'foeItem', { item });
  const remedy = itemOf(item)?.remedy;
  if (remedy) Object.assign(foe, treat(foe, remedy));
  tell(fight, 'better', { side: 'foe' });
}

/** One attack of a turn, with those that go on by themselves counted. */
function play(fight: Fight, side: Side, chosen: number | null): void {
  const { battle } = fight;
  const stand = battle.stand[side];
  if (battle.winner || active(battle, side).hp === 0) return;
  // An encore that came before its turn changes what it had in mind.
  const id = bound(battle, side) ?? (stand.encore && chosen !== null ? stand.encore.move : chosen);
  attack(fight, side, id);
  const { locked } = stand;
  if (!locked || battle.stand[side] !== stand) return;
  locked.count += 1;
  locked.turns -= 1;
  if (locked.turns > 0) return;
  stand.locked = null;
  if (stand.uproar > 0) {
    stand.uproar = 0;
    tell(fight, 'calms', { side });
  } else if (move(locked.move).fx === 28) confuse(fight, side, true);
}

/** Who has lost, and who takes the place of a rival that fainted. */
function settle(fight: Fight): void {
  const { battle } = fight;
  for (const side of SIDES) faint(fight, side);
  const lost = (side: Side) => battle[side].every(({ hp }) => hp === 0);
  if (lost('mine')) battle.winner = 'foe';
  else if (lost('foe')) battle.winner = 'mine';
  if (battle.winner) {
    battle.mustSwitch = false;
    for (const side of SIDES) {
      restore(battle, side);
      battle.stand[side].looks = null;
    }
    return;
  }
  if (active(battle, 'foe').hp === 0) {
    enter(fight, 'foe', battle.foe.findIndex(({ hp }) => hp > 0), 'go');
    // Spikes may be too much for it.
    if (active(battle, 'foe').hp === 0) {
      settle(fight);
      return;
    }
  }
  battle.mustSwitch = active(battle, 'mine').hp === 0;
}

const WEATHERPROOF = { sand: ['rock', 'ground', 'steel'], hail: ['ice'] } as const;

/** What happens to one side when a turn is over. */
function endFor(fight: Fight, side: Side): void {
  const { battle, random } = fight;
  const [one, stand, field] = [active(battle, side), battle.stand[side], battle.field[side]];
  const rival = other(side);
  const alive = () => one.hp > 0;
  if (field.wish && (field.wish.turns -= 1) === 0) {
    if (alive()) heal(fight, side, field.wish.hp, 'wishTrue');
    field.wish = null;
  }
  if (field.doom && (field.doom.turns -= 1) === 0) {
    if (alive()) hurt(fight, side, field.doom.damage, 'doomHits', { move: field.doom.move });
    field.doom = null;
  }
  const weather = weatherOf(battle);
  if (alive() && (weather === 'sand' || weather === 'hail') && !stand.away) {
    const proof: readonly string[] = WEATHERPROOF[weather];
    if (!one.types.some((type) => proof.includes(type)) && !(weather === 'sand' && one.ability === 'sand-veil')) hurt(fight, side, share(fight, side, 16), `buffets.${weather}`);
  }
  if (alive() && weather === 'rain' && one.ability === 'rain-dish') heal(fight, side, share(fight, side, 16), 'healed');
  if (alive() && stand.rooted) heal(fight, side, share(fight, side, 16), 'healed');
  if (alive() && holds(battle, side, 'leftovers')) heal(fight, side, share(fight, side, 16), 'leftovers', { item: 'leftovers' });
  if (alive() && one.ability === 'shed-skin' && one.status && random() < 1 / 3) cure(fight, side);
  if (alive() && one.ability === 'speed-boost' && stand.settled) shift(fight, side, 'speed', 1, side, true);
  if (alive() && stand.seeded) {
    const drained = hurt(fight, side, share(fight, side, 8), 'seedDrains');
    if (active(battle, rival).hp > 0) {
      if (one.ability === 'liquid-ooze') hurt(fight, rival, drained, 'ooze');
      else heal(fight, rival, drained);
    }
  }
  if (alive() && (one.status === 'poison' || one.status === 'burn')) hurt(fight, side, share(fight, side, 8), `hurts.${one.status}`);
  if (alive() && one.status === 'toxic') {
    one.count = Math.min(15, one.count + 1);
    hurt(fight, side, (one.stats.hp / 16) * one.count, 'hurts.poison');
  }
  if (alive() && stand.nightmare) {
    if (one.status === 'sleep') hurt(fight, side, share(fight, side, 4), 'hurts.nightmare');
    else stand.nightmare = false;
  }
  if (alive() && stand.cursed) hurt(fight, side, share(fight, side, 4), 'hurts.curse');
  if (alive() && stand.bound > 0) {
    stand.bound -= 1;
    if (stand.bound === 0) tell(fight, 'breaksFree', { side });
    else hurt(fight, side, share(fight, side, 16), 'hurts.bound');
  }
  if (alive() && stand.yawn > 0 && (stand.yawn -= 1) === 0) afflict(fight, side, 'sleep', rival);
  if (alive() && stand.perish > 0) {
    stand.perish -= 1;
    tell(fight, 'perishes', { side, hits: stand.perish });
    if (stand.perish === 0) {
      one.hp = 0;
      faint(fight, side);
    }
  }
  if (stand.disabled && (stand.disabled.turns -= 1) === 0) stand.disabled = null;
  if (stand.encore) {
    stand.encore.turns -= 1;
    if (stand.encore.turns <= 0 || !one.moves.some((slot) => slot.move === stand.encore?.move && slot.pp > 0)) stand.encore = null;
  }
  for (const key of ['taunted', 'aimed', 'charged'] as const) stand[key] = Math.max(0, stand[key] - 1);
  for (const key of ['reflect', 'screen', 'mist', 'safeguard'] as const) {
    if (field[key] > 0 && (field[key] -= 1) === 0) tell(fight, `fieldEnds.${key}`, { side, species: undefined });
  }
  if (alive()) eat(fight, side);
}

function endTurn(fight: Fight): void {
  const { battle } = fight;
  if (battle.weather && (battle.weather.turns -= 1) === 0) {
    tell(fight, `weatherEnds.${battle.weather.kind}`);
    battle.weather = null;
    adapt(fight);
  }
  const order = speedOf(battle, 'mine') >= speedOf(battle, 'foe') ? SIDES : [...SIDES].reverse();
  for (const side of order) endFor(fight, side);
  for (const side of SIDES) {
    Object.assign(battle.stand[side], {
      settled: true, moved: false, flinched: false, protecting: false, enduring: false, bouncing: false, snatching: false, taken: { physical: 0, special: 0 },
    });
  }
  battle.turn += 1;
}

/** Plays my action and the rival's answer. An action that is not possible now changes nothing. */
export function playTurn(before: Battle, action: Action, skill: number, random: Random): Turn {
  const nothing: Turn = { battle: before, frames: [] };
  if (before.winner) return nothing;
  if (before.mustSwitch ? action.kind !== 'switch' : false) return nothing;
  if (action.kind === 'switch' && !canSwitchTo(before, action.to)) return nothing;
  if (action.kind === 'item' && !canUse(before, action.item, action.to, action.slot)) return nothing;
  if (action.kind === 'attack' && bound(before, 'mine') === null) {
    const slot = active(before, 'mine').moves.find((one) => one.move === action.move);
    // Without any attack left it can only struggle.
    if (slot ? blocked(before, 'mine', slot) !== null : active(before, 'mine').moves.some((one) => blocked(before, 'mine', one) === null)) return nothing;
  }

  const fight: Fight = { battle: JSON.parse(JSON.stringify(before)) as Battle, random, frames: [] };
  const { battle } = fight;
  // Taking the place of one that fainted is free.
  if (before.mustSwitch && action.kind === 'switch') {
    enter(fight, 'mine', action.to, 'go');
    battle.mustSwitch = false;
    settle(fight);
    return { battle, frames: fight.frames };
  }

  const heals = bound(battle, 'foe') === null && wantsPotion(battle);
  const theirs = heals ? null : (bound(battle, 'foe') ?? chooseAttack(fight, 'foe', skill));
  if (action.kind === 'attack') {
    const mine = bound(battle, 'mine') ?? action.move;
    if (heals) potion(fight);
    const priority = (id: number | null) => (id ? (move(id).priority ?? PRIORITY_OF_NOTHING) : PRIORITY_OF_NOTHING);
    const quick = (side: Side) => holds(battle, side, 'quick-claw') && random() < 0.2;
    const [mySpeed, theirSpeed] = [quick('mine') ? Infinity : speedOf(battle, 'mine'), quick('foe') ? Infinity : speedOf(battle, 'foe')];
    const iGoFirst = priority(mine) !== priority(theirs) ? priority(mine) > priority(theirs) : mySpeed !== theirSpeed ? mySpeed > theirSpeed : random() < 0.5;
    const order: [Side, number | null][] = [['mine', mine], ['foe', theirs]];
    if (!iGoFirst) order.reverse();
    for (const [side, id] of order) {
      if (side === 'foe' && heals) continue;
      const standing = active(battle, side);
      // Whoever was dragged in this turn does not attack yet.
      if (battle.stand[side].moved || active(before, side).species !== standing.species) continue;
      play(fight, side, id);
    }
  } else {
    if (action.kind === 'switch') {
      const chases = theirs !== null && theirs > 0 && move(theirs).fx === PURSUIT;
      if (chases) play(fight, 'foe', theirs);
      if (active(battle, 'mine').hp > 0) enter(fight, 'mine', action.to, 'go');
      if (heals) potion(fight);
      else if (!chases) play(fight, 'foe', theirs);
    } else {
      useItem(fight, action);
      if (heals) potion(fight);
      else play(fight, 'foe', theirs);
    }
  }
  const lost = (side: Side) => battle[side].every(({ hp }) => hp === 0);
  if (!lost('mine') && !lost('foe')) endTurn(fight);
  settle(fight);
  return { battle, frames: fight.frames };
}

/** How well an attack does against who is out, to help choose: 0, below 1, 1 or above. Null if it does no damage. */
export function hint(battle: Battle, id: number): number | null {
  const what = move(id);
  return what.power === 0 ? null : matchup(battle, 'mine', what.type, 'foe');
}

/** The EXP each of the winning team earns, as the games count it for a rival's Pokémon. */
export const expFor = (foes: readonly Pick<Fighter, 'species' | 'level'>[]): number =>
  foes.reduce((total, { species, level }) => total + Math.floor((expYield(species) * level * 1.5) / 7), 0);
export const LUCKY_EGG = 1.5;

const TRAINER_PAY = 32;
const LEADER_PAY = 100;
/** The money for beating a team, by its strongest. */
export const payFor = (foes: readonly Pick<Fighter, 'level'>[], leader: boolean): number => Math.max(...foes.map(({ level }) => level)) * (leader ? LEADER_PAY : TRAINER_PAY);

/** What one carries after a battle: only what it ate is gone, and only what it took is new. */
export const itemAfter = (before: string | null, after: Fighter): string | null => (after.ate ? null : (before ?? after.item));
