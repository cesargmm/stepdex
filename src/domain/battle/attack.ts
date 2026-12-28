import type { PokemonType } from '@/domain/pokedex';

import { allMoves, Move, move, StageKey } from './battledex';
import { chanceToHit, damageOf, LEAST_LUCK, matchup, powerOf, typeOf } from './damage';
import { adapt, afflict, arrive, canCatch, confuse, cure, eat, faint, heal, hurt, lastOf, setWeather, share, shift } from './effects';
import { Ailment, isSpecial, MoveSlot } from './fighter';
import { able, active, become, Fight, holds, newStand, other, restore, Side, Stand, tell, weatherOf } from './state';
import { effectiveness } from './typeChart';

/** One Pokémon's attack, from whether it can move to everything it leaves behind. */

const STRUGGLE = 165;
const WEATHER_TURNS = 5;
const SCREEN_TURNS = 5;
/** Two or three hits as often as each other, and four or five a third as often. */
const HITS = [2, 2, 2, 3, 3, 3, 4, 5];
const CRITICALS = [1 / 16, 1 / 8, 1 / 4, 1 / 3, 1 / 2];
const SHARP: ReadonlySet<number> = new Set([44, 76, 201, 210]);
/** Attacks that reach who is out of reach. */
const REACHES: Record<NonNullable<Stand['away']>, ReadonlySet<string>> = {
  air: new Set(['gust', 'twister', 'thunder', 'sky-uppercut']),
  ground: new Set(['earthquake', 'magnitude', 'fissure']),
  water: new Set(['surf', 'whirlpool']),
};
/** The turn before: what is told, and where it goes. */
const CHARGES: Record<number, Stand['away']> = { 40: null, 76: null, 146: null, 152: null, 156: 'air', 256: 'water', 257: 'ground', 264: 'air' };
/** What does not go at who is across, so nothing they do stops it. */
const AT_ONESELF: ReadonlySet<number> = new Set([
  31, 33, 35, 36, 38, 47, 48, 54, 66, 80, 86, 94, 98, 99, 103, 112, 113, 115, 116, 117, 125, 128, 133, 137, 138, 143, 144, 154, 161, 163, 165, 173, 174, 175, 177, 180, 181, 182,
  184, 185, 193, 194, 195, 196, 202, 211, 214, 26, 84, 10_001, 11, 12, 17, 51, 52, 53, 55, 109, 157, 207, 209, 212, 213, 93,
]);
/** Copying or calling these would never end, or make no sense. */
const NOT_CALLED: ReadonlySet<string> = new Set([
  'metronome', 'struggle', 'sketch', 'mimic', 'counter', 'mirror-coat', 'protect', 'detect', 'endure', 'destiny-bond', 'sleep-talk', 'thief', 'covet', 'follow-me', 'snatch',
  'helping-hand', 'trick', 'focus-punch', 'mirror-move', 'assist', 'transform', 'nature-power', 'magic-coat', 'encore', 'bide', 'uproar',
]);
/** What Snatch takes: what others do for themselves. */
const SNATCHED: ReadonlySet<number> = new Set([10_001, 11, 12, 17, 33, 36, 38, 47, 48, 51, 52, 53, 55, 66, 80, 103, 109, 125, 133, 143, 157, 161, 163, 175, 182, 194, 207, 209, 212, 213]);
/** What Magic Coat sends back: what others do to its user without hurting. */
const BOUNCED: ReadonlySet<number> = new Set([2, 19, 20, 21, 24, 25, 34, 50, 59, 60, 61, 63, 67, 68, 85, 107, 119, 121, 167, 168, 188, 206]);

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)];
const luckOf = (random: () => number): number => LEAST_LUCK + random() * (1 - LEAST_LUCK);
/** Sleep Talk and Snore are for the ones that sleep. */
const isForSleeping = ({ fx }: Move) => fx === 98 || fx === 93;

/** Whether it can use that attack now, whatever comes of it. The reason why not, or null. */
export function blocked(battle: Fight['battle'], side: Side, slot: MoveSlot): string | null {
  const [stand, rival] = [battle.stand[side], battle.stand[other(side)]];
  const what = move(slot.move);
  if (slot.pp <= 0) return 'noPoints';
  if (stand.disabled?.move === slot.move) return 'disabled';
  if (stand.taunted > 0 && what.power === 0) return 'taunted';
  if (stand.tormented && stand.lastMove === slot.move) return 'tormented';
  if (stand.encore && stand.encore.move !== slot.move) return 'encored';
  if (stand.chosen !== null && holds(battle, side, 'choice-band') && stand.chosen !== slot.move && active(battle, side).moves.some((one) => one.move === stand.chosen)) return 'chosen';
  if (rival.imprisoning && active(battle, other(side)).moves.some((one) => one.move === slot.move)) return 'sealed';
  return null;
}

/** What it will do whatever it is told: go on with what it started, or rest. Null when it is free to choose. */
export function bound(battle: Fight['battle'], side: Side): number | null {
  const stand = battle.stand[side];
  if (stand.recharging) return 0;
  return stand.charging ?? stand.locked?.move ?? (stand.bide ? 117 : null);
}

/** False when something keeps it from moving this turn. */
function canMove(fight: Fight, side: Side, what: Move | null): boolean {
  const { battle, random } = fight;
  const [one, stand] = [active(battle, side), battle.stand[side]];
  const drop = () => Object.assign(stand, { charging: null, away: null, locked: null, bide: null, uproar: 0 });
  if (one.status === 'sleep') {
    one.count -= able(battle, side, 'early-bird') ? 2 : 1;
    if (one.count > 0) {
      tell(fight, 'asleep', { side });
      if (!what || !isForSleeping(what)) return false;
    } else cure(fight, side, 'wakes');
  }
  if (one.status === 'freeze') {
    if (what?.fx === 126 || random() < 0.2) cure(fight, side, 'thaws');
    else {
      tell(fight, 'frozen', { side });
      return false;
    }
  }
  if (stand.recharging) {
    stand.recharging = false;
    tell(fight, 'recharges', { side });
    return false;
  }
  if (able(battle, side, 'truant')) {
    stand.loafing = !stand.loafing;
    if (!stand.loafing) {
      tell(fight, 'loafs', { side });
      return false;
    }
  }
  if (stand.flinched) {
    tell(fight, 'flinches', { side });
    drop();
    return false;
  }
  if (stand.confused > 0) {
    stand.confused -= 1;
    if (stand.confused === 0) tell(fight, 'snapsOut', { side });
    else {
      tell(fight, 'isConfused', { side });
      if (random() < 0.5) {
        const blow = (((Math.floor((2 * one.level) / 5) + 2) * 40 * one.stats.attack) / one.stats.defense / 50 + 2) * luckOf(random);
        hurt(fight, side, blow, 'hitsItself');
        drop();
        return false;
      }
    }
  }
  if (one.status === 'paralysis' && random() < 0.25) {
    tell(fight, 'paralysed', { side });
    drop();
    return false;
  }
  if (stand.love) {
    if (active(battle, other(side)).hp > 0 && random() < 0.5) {
      tell(fight, 'inLove', { side });
      return false;
    }
  }
  return true;
}

/** Plays one side's attack: `id` is null when it has none left to use. */
export function attack(fight: Fight, side: Side, id: number | null): void {
  const { battle } = fight;
  const [one, stand] = [active(battle, side), battle.stand[side]];
  if (one.hp === 0 || battle.winner) return;
  const goesOn = bound(battle, side) !== null;
  stand.bonded = false;
  stand.grudge = false;
  if (goesOn && id === 0) {
    canMove(fight, side, null);
    stand.moved = true;
    return;
  }
  const what = move(id ?? STRUGGLE);
  if (![112, 117].includes(what.fx)) stand.guards = 0;
  const slot = one.moves.find((mine) => mine.move === id);
  const ready = canMove(fight, side, what);
  stand.moved = true;
  if (!ready) return;
  // Something may have changed since it was chosen.
  const why = slot && !goesOn ? blocked(battle, side, slot) : null;
  if (why) {
    tell(fight, `cannot.${why}`, { side, move: what.id });
    return;
  }
  if (slot && !goesOn) {
    const presses = !AT_ONESELF.has(what.fx) && able(battle, other(side), 'pressure');
    slot.pp = Math.max(0, slot.pp - (presses ? 2 : 1));
    if (holds(battle, side, 'choice-band')) stand.chosen = what.id;
  }
  if (id === null) tell(fight, 'struggles', { side });
  const before = stand.lastMove;
  perform(fight, side, what);
  if (stand.lastMove === before || what.id !== STRUGGLE) stand.lastMove = what.id;
  if (one.hp > 0) eat(fight, side);
}

function fail(fight: Fight, side: Side): void {
  tell(fight, 'fails', { side });
  const stand = fight.battle.stand[side];
  if (stand.locked && stand.uproar === 0) stand.locked = null;
  stand.cuts = 0;
}

/** The attack itself, whether it was chosen or another one called it. */
function perform(fight: Fight, side: Side, what: Move, called = false): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe, stand, rival] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target]];

  if (what.fx in CHARGES) {
    if (stand.charging === null && !(what.key === 'solar-beam' && weatherOf(battle) === 'sun')) {
      stand.charging = what.id;
      stand.away = CHARGES[what.fx];
      tell(fight, `charges.${stand.away ?? 'light'}`, { side, move: what.id });
      if (what.fx === 146) shift(fight, side, 'defense', 1);
      return;
    }
    stand.charging = null;
    stand.away = null;
  }
  if (what.fx === 27) {
    bide(fight, side, what);
    return;
  }
  tell(fight, 'uses', { side, move: what.id });
  if (what.fx === 171 && stand.taken.physical + stand.taken.special > 0) {
    tell(fight, 'losesFocus', { side });
    return;
  }
  if (called === false && SNATCHED.has(what.fx) && rival.snatching && foe.hp > 0) {
    rival.snatching = false;
    tell(fight, 'snatches', { side: target, move: what.id });
    perform(fight, target, what, true);
    return;
  }
  if (AT_ONESELF.has(what.fx) && what.power === 0) {
    doForItself(fight, side, what);
    return;
  }
  if (foe.hp === 0) {
    fail(fight, side);
    return;
  }
  if (rival.bouncing && BOUNCED.has(what.fx)) {
    rival.bouncing = false;
    tell(fight, 'bounces', { side: target, move: what.id });
    doToOther(fight, target, what);
    return;
  }
  if (what.fx === 149) {
    if (battle.field[target].doom) fail(fight, side);
    else {
      battle.field[target].doom = { turns: 3, damage: damageOf(battle, side, { ...what, type: 'unknown' }, { power: what.power, luck: luckOf(random) }), move: what.id };
      tell(fight, 'foresees', { side, move: what.id });
    }
    return;
  }
  // It goes on and on, hitting or not.
  if (what.fx === 28 && !stand.locked) stand.locked = { move: what.id, turns: 2 + Math.floor(random() * 2), count: 0 };
  if (what.fx === 118 && !stand.locked) stand.locked = { move: what.id, turns: 5, count: 0 };
  if (what.fx === 160 && !stand.locked) {
    stand.uproar = 2 + Math.floor(random() * 4);
    stand.locked = { move: what.id, turns: stand.uproar, count: 0 };
    for (const each of [side, target]) if (active(battle, each).status === 'sleep') cure(fight, each, 'wakes');
  }

  if (rival.protecting) {
    tell(fight, 'protected', { side: target });
    missed(fight, side, what);
    return;
  }
  if (rival.away && !REACHES[rival.away].has(what.key) && stand.aimed === 0) {
    tell(fight, 'misses', { side });
    missed(fight, side, what);
    return;
  }
  if (what.sound && able(battle, target, 'soundproof')) {
    tell(fight, 'ability', { side: target, ability: 'soundproof' });
    return;
  }
  if (what.fx === 39) {
    knockOut(fight, side, what);
    return;
  }
  const hits = random() < chanceToHit(battle, side, what);
  if (stand.aimed > 0) stand.aimed = 0;
  if (what.power === 0 && !FIXED.has(what.fx)) {
    if (!hits) tell(fight, 'misses', { side });
    else doToOther(fight, side, what);
    return;
  }
  if (!hits) {
    if (what.fx === 8) blowUp(fight, side);
    tell(fight, 'misses', { side });
    missed(fight, side, what);
    return;
  }
  strike(fight, side, what);
}

/** Attacks without a power that hurt all the same: by their own rule, or by powerOf. */
const FIXED: ReadonlySet<number> = new Set([41, 42, 88, 89, 90, 100, 122, 123, 124, 127, 131, 136, 145, 155, 162, 190, 191, 197]);

/** What missing costs. */
function missed(fight: Fight, side: Side, what: Move): void {
  const stand = fight.battle.stand[side];
  stand.cuts = 0;
  if (what.fx === 118) stand.locked = null;
  if (what.fx === 46 && active(fight.battle, side).hp > 0) {
    hurt(fight, side, Math.max(1, damageOf(fight.battle, side, what, { power: what.power, luck: luckOf(fight.random) }) / 2), 'crashes');
  }
}

function blowUp(fight: Fight, side: Side): void {
  active(fight.battle, side).hp = 0;
}

function knockOut(fight: Fight, side: Side, what: Move): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe] = [active(battle, side), active(battle, target)];
  if (matchup(battle, side, what.type, target) === 0) tell(fight, 'noEffect', { side: target });
  else if (able(battle, target, 'sturdy')) tell(fight, 'ability', { side: target, ability: 'sturdy' });
  else if (foe.level > one.level) fail(fight, side);
  else if (random() * 100 >= 30 + one.level - foe.level) tell(fight, 'misses', { side });
  else {
    battle.stand[target].hitBy = what.id;
    hurt(fight, target, foe.hp, 'knockedOut');
  }
}

function bide(fight: Fight, side: Side, what: Move): void {
  const { battle } = fight;
  const [stand, target] = [battle.stand[side], other(side)];
  if (!stand.bide) {
    tell(fight, 'uses', { side, move: what.id });
    stand.bide = { turns: 2, damage: 0 };
    return;
  }
  stand.bide.turns -= 1;
  if (stand.bide.turns > 0) {
    tell(fight, 'bides', { side });
    return;
  }
  const { damage } = stand.bide;
  stand.bide = null;
  tell(fight, 'unleashes', { side });
  if (damage === 0 || matchup(battle, side, 'normal', target) === 0 || battle.stand[target].protecting) fail(fight, side);
  else hurt(fight, target, damage * 2, 'isHit');
}

/** The damage of what does not go by the formula. Null when it does; 0 when it fails. */
function fixedDamage(fight: Fight, side: Side, what: Move): number | null {
  const { battle, random } = fight;
  const [one, foe, { taken }] = [active(battle, side), active(battle, other(side)), battle.stand[side]];
  switch (what.fx) {
    case 41:
      return Math.max(1, Math.floor(foe.hp / 2));
    case 42:
      return 40;
    case 131:
      return 20;
    case 88:
      return one.level;
    case 89:
      return Math.max(1, Math.floor(one.level * (0.5 + random())));
    case 90:
      return taken.physical * 2;
    case 145:
      return taken.special * 2;
    case 190:
      return Math.max(0, foe.hp - one.hp);
    default:
      return null;
  }
}

/** An attack that hits: its damage, once or several times, and what comes with it. */
function strike(fight: Fight, side: Side, what: Move): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe, stand, rival] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target]];
  const type = typeOf(battle, side, what);

  if ((what.fx === 93 && one.status !== 'sleep') || (what.fx === 9 && foe.status !== 'sleep') || (what.fx === 159 && stand.settled) || (what.fx === 162 && stand.stock === 0)) {
    fail(fight, side);
    return;
  }
  if (what.fx === 8 && (able(battle, side, 'damp') || able(battle, target, 'damp'))) {
    tell(fight, 'ability', { side: able(battle, target, 'damp') ? target : side, ability: 'damp' });
    return;
  }
  // These abilities feed on it.
  const drinks = (type === 'water' && able(battle, target, 'water-absorb')) || (type === 'electric' && able(battle, target, 'volt-absorb'));
  if (drinks || (type === 'fire' && able(battle, target, 'flash-fire') && foe.status !== 'freeze')) {
    tell(fight, 'ability', { side: target, ability: foe.ability });
    if (drinks) heal(fight, target, foe.stats.hp / 4, 'healed');
    else rival.onFire = true;
    return;
  }
  const effect = matchup(battle, side, type, target);
  if (effect === 0) {
    tell(fight, 'noEffect', { side: target });
    if (what.fx === 8) {
      blowUp(fight, side);
      faint(fight, side);
    } else missed(fight, side, what);
    return;
  }
  if (what.fx === 123 && random() < 0.2) {
    if (!heal(fight, target, foe.stats.hp / 4, 'healed')) tell(fight, 'noEffect', { side: target });
    return;
  }
  if (what.fx === 187) {
    const field = battle.field[target];
    if (field.reflect > 0 || field.screen > 0) tell(fight, 'breaksWall', { side: target });
    field.reflect = 0;
    field.screen = 0;
  }
  const fixed = fixedDamage(fight, side, what);
  if (fixed === 0) {
    fail(fight, side);
    return;
  }

  const total = what.fx === 105 ? 3 : what.fx === 155 ? battle[side].filter(({ hp, status }) => hp > 0 && status === null).length : what.hits ? (what.hits[0] === what.hits[1] ? what.hits[0] : pick(HITS, random)) : 1;
  let [dealt, count] = [0, 0];
  let anyCritical = false;
  const hadDoll = rival.doll > 0;
  while (count < total && foe.hp > 0 && one.hp > 0) {
    // Each kick can miss.
    if (what.fx === 105 && count > 0 && random() >= chanceToHit(battle, side, what)) break;
    count += 1;
    const sharpness = (SHARP.has(what.fx) ? 1 : 0) + (stand.focused ? 2 : 0) + (holds(battle, side, 'scope-lens') ? 1 : 0) + (isLucky(one) ? 2 : 0);
    const critical = fixed === null && !able(battle, target, 'battle-armor', 'shell-armor') && random() < CRITICALS[Math.min(4, sharpness)];
    const base = what.fx === 105 ? what.power * count : what.fx === 155 ? 10 : what.fx === 123 ? pick([40, 40, 40, 40, 80, 80, 80, 120], random) : powerOf(battle, side, what, random);
    const damage = fixed ?? damageOf(battle, side, what, { power: base, critical, luck: luckOf(random), times: timesOf(fight, side, what) });
    anyCritical ||= critical;
    dealt += land(fight, side, what, damage, type);
    if (critical && foe.hp > 0) tell(fight, 'critical');
  }
  if (anyCritical && foe.hp === 0) tell(fight, 'critical');
  if (fixed === null && effect !== 1) tell(fight, effect > 1 ? 'super' : 'weak');
  if (total > 1 && what.fx !== 155) tell(fight, 'times', { hits: count });
  stand.cuts = what.fx === 120 ? stand.cuts + 1 : 0;
  if (what.fx === 8) blowUp(fight, side);
  faint(fight, target);
  afterwards(fight, side, what, dealt, hadDoll);
  faint(fight, side);
}

const isLucky = ({ item, species }: { item: string | null; species: number }) => (item === 'lucky-punch' && species === 113) || (item === 'stick' && species === 83);

/** What doubles an attack for the occasion. */
function timesOf(fight: Fight, side: Side, what: Move): number {
  const { battle } = fight;
  const [stand, rival, foe] = [battle.stand[side], battle.stand[other(side)], active(battle, other(side))];
  let times = 1;
  if (rival.away && what.key !== 'thunder' && what.key !== 'sky-uppercut' && what.key !== 'fissure') times *= 2;
  if ((what.fx === 151 || what.key === 'astonish' || what.key === 'extrasensory' || what.key === 'needle-arm') && rival.small) times *= 2;
  if (what.fx === 172 && foe.status === 'paralysis') times *= 2;
  if (what.fx === 186 && stand.taken.physical + stand.taken.special > 0) times *= 2;
  return times;
}

/** One hit reaches the other, or its substitute. Gives the damage done. */
function land(fight: Fight, side: Side, what: Move, damage: number, type: Move['type']): number {
  const { battle, random } = fight;
  const target = other(side);
  const [foe, rival] = [active(battle, target), battle.stand[target]];
  rival.hitBy = what.id;
  if (rival.doll > 0) {
    const done = Math.min(rival.doll, damage);
    rival.doll -= done;
    tell(fight, rival.doll > 0 ? 'dollTakes' : 'dollBreaks', { side: target, hit: target });
    return done;
  }
  let done = Math.min(foe.hp, damage);
  const lasts = rival.enduring || (what.fx === 102 && done === foe.hp) || (holds(battle, target, 'focus-band') && done === foe.hp && random() < 0.1);
  const clings = lasts && done === foe.hp;
  if (clings) done -= 1;
  foe.hp -= done;
  rival.taken[isSpecial(type) ? 'special' : 'physical'] += done;
  if (rival.bide) rival.bide.damage += done;
  tell(fight, 'isHit', { side: target, hit: target });
  if (clings && what.fx !== 102) tell(fight, 'endures', { side: target });
  if (rival.raging && foe.hp > 0) shift(fight, target, 'attack', 1);
  if (foe.status === 'freeze' && type === 'fire' && foe.hp > 0) cure(fight, target, 'thaws');
  if (foe.hp > 0 && able(battle, target, 'color-change') && type !== 'unknown' && !foe.types.includes(type)) {
    become(battle, target, { types: [type] });
    tell(fight, 'becomes', { side: target, type });
  }
  if (what.contact) touch(fight, side);
  return done;
}

/** What touching it does. */
function touch(fight: Fight, side: Side): void {
  const { battle, random } = fight;
  const target = other(side);
  const one = active(battle, side);
  const { ability } = active(battle, target);
  const lucky = () => random() < 1 / 3;
  if (one.hp === 0) return;
  if (ability === 'rough-skin') hurt(fight, side, share(fight, side, 16), 'roughSkin');
  else if (ability === 'static' && lucky()) afflict(fight, side, 'paralysis', target);
  else if (ability === 'poison-point' && lucky()) afflict(fight, side, 'poison', target);
  else if (ability === 'flame-body' && lucky()) afflict(fight, side, 'burn', target);
  else if (ability === 'effect-spore' && random() < 0.1) afflict(fight, side, pick<Ailment>(['sleep', 'poison', 'paralysis'], random), target);
  else if (ability === 'cute-charm' && lucky()) charm(fight, side);
}

/** Falls for the one across, if they are of opposite genders. */
function charm(fight: Fight, side: Side): boolean {
  const { battle } = fight;
  const [one, foe, stand] = [active(battle, side), active(battle, other(side)), battle.stand[side]];
  if (stand.love || !one.gender || !foe.gender || one.gender === foe.gender || able(battle, side, 'oblivious')) return false;
  stand.love = true;
  tell(fight, 'fallsInLove', { side });
  eat(fight, side);
  return true;
}

/** Everything an attack does besides its damage. */
function afterwards(fight: Fight, side: Side, what: Move, dealt: number, hadDoll: boolean): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe, stand, rival] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target]];
  const recoil = (parts: number) => {
    if (dealt > 0 && !able(battle, side, 'rock-head')) hurt(fight, side, dealt / parts, 'recoil');
  };

  // For who attacks.
  if (what.fx === 4 || what.fx === 9) {
    if (able(battle, target, 'liquid-ooze')) hurt(fight, side, dealt / 2, 'ooze');
    else heal(fight, side, dealt / 2, 'drains');
  }
  if (what.id === STRUGGLE) hurt(fight, side, dealt / 4, 'recoil');
  if (what.fx === 49) recoil(4);
  if (what.fx === 199 || what.fx === 263) recoil(3);
  if (what.fx === 81) stand.recharging = true;
  if (what.fx === 82) stand.raging = true;
  if (what.fx === 35) tell(fight, 'coins');
  if (what.fx === 162) stand.stock = 0;
  if (what.fx === 130) {
    const freed = stand.bound > 0 || stand.seeded || battle.field[side].spikes > 0;
    Object.assign(stand, { bound: 0, seeded: false });
    battle.field[side].spikes = 0;
    if (freed) tell(fight, 'breaksFree', { side });
  }
  if (dealt > 0 && holds(battle, side, 'shell-bell')) heal(fight, side, dealt / 8, 'drains');
  if (what.fx === 172 && foe.status === 'paralysis' && foe.hp > 0) cure(fight, target);
  const lucky = (chance = 100) => random() * 100 < chance * (able(battle, side, 'serene-grace') ? 2 : 1);
  if (what.stats && !(what.fx >= 69 && what.fx <= 74) && lucky(what.chance)) {
    for (const [stat, by] of Object.entries(what.stats)) shift(fight, side, stat as StageKey, by);
  }

  if (foe.hp === 0) {
    if (rival.bonded && one.hp > 0) {
      one.hp = 0;
      tell(fight, 'bond', { side: target });
      faint(fight, side);
    }
    const slot = one.moves.find((mine) => mine.move === what.id);
    if (rival.grudge && slot) {
      slot.pp = 0;
      tell(fight, 'grudge', { side, move: what.id });
    }
    return;
  }
  if (hadDoll) return;
  if (what.fx === 106 && foe.item && !one.item && !able(battle, target, 'sticky-hold')) {
    one.item = foe.item;
    foe.item = null;
    tell(fight, 'steals', { side, item: one.item });
  }
  if (what.fx === 189 && foe.item && !able(battle, target, 'sticky-hold')) {
    tell(fight, 'drops', { side: target, item: foe.item });
    foe.item = null;
  }
  // The rest only reaches who has no Shield Dust, and by chance.
  if (able(battle, target, 'shield-dust')) return;
  const flinches = [32, 76, 93, 147, 151, 159].includes(what.fx) ? what.chance : holds(battle, side, 'kings-rock') ? 10 : 0;
  if (flinches && !rival.moved && !able(battle, target, 'inner-focus') && lucky(flinches)) rival.flinched = true;
  if (what.fx === 43 || what.fx === 262) {
    if (rival.bound === 0) {
      rival.bound = 2 + Math.floor(random() * 4);
      tell(fight, 'isBound', { side: target, move: what.id });
    }
    return;
  }
  const added = ADDED[what.fx];
  const given = added && lucky(what.chance) ? pick(added, random) : null;
  if (given === 'confusion') confuse(fight, target);
  else if (given) afflict(fight, target, given, side);
  if (what.fx === 198 && lucky(what.chance)) afflict(fight, target, 'paralysis', side);
  if (what.stats && what.fx >= 69 && what.fx <= 74 && lucky(what.chance)) {
    for (const [stat, by] of Object.entries(what.stats)) shift(fight, target, stat as StageKey, by, side, true);
  }
}
/** The state that can come with a hit. */
const ADDED: Record<number, readonly (Ailment | 'confusion')[]> = {
  3: ['poison'], 5: ['burn'], 6: ['freeze'], 7: ['paralysis'], 37: ['burn', 'freeze', 'paralysis'], 77: ['confusion'], 78: ['poison'], 126: ['burn'], 153: ['paralysis'],
  201: ['burn'], 203: ['toxic'], 210: ['poison'], 261: ['freeze'], 263: ['paralysis'], 264: ['paralysis'],
};
const STATES: Record<number, Ailment> = { 2: 'sleep', 34: 'toxic', 67: 'poison', 68: 'paralysis', 168: 'burn' };

/** What one does to the other without hurting. */
function doToOther(fight: Fight, side: Side, what: Move): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe, stand, rival] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target]];
  const done = (ok: boolean) => {
    if (!ok) fail(fight, side);
  };
  // A substitute stands in the way of almost everything.
  if (rival.doll > 0 && ![10, 29, 31, 58, 87, 91, 95, 101, 114, 166, 176, 179, 192].includes(what.fx)) {
    fail(fight, side);
    return;
  }
  if (what.fx in STATES) {
    const status = STATES[what.fx];
    // Thunder Wave is still electricity; the rest does not mind the type.
    if (what.key === 'thunder-wave' && matchup(battle, target, 'electric', target) === 0) tell(fight, 'noEffect', { side: target });
    else done(afflict(fight, target, status, side));
    return;
  }
  if (what.fx === 119 || what.fx === 167) {
    for (const [stat, by] of Object.entries(what.stats ?? {})) shift(fight, target, stat as StageKey, by, side);
    confuse(fight, target);
    return;
  }
  if (what.fx === 169) {
    shift(fight, target, 'attack', -2, side);
    shift(fight, target, 'spAttack', -2, side);
    one.hp = 0;
    faint(fight, side);
    return;
  }
  if (what.stats) {
    for (const [stat, by] of Object.entries(what.stats)) shift(fight, target, stat as StageKey, by, side);
    return;
  }
  const last = lastOf(rival);
  const lastSlot = last && foe.moves.find((slot) => slot.move === last.id);
  switch (what.fx) {
    case 29: {
      const others = battle[target].flatMap(({ hp }, i) => (hp > 0 && i !== battle.out[target] ? [i] : []));
      if (others.length === 0 || rival.rooted || able(battle, target, 'suction-cups')) done(false);
      else {
        enter(fight, target, pick(others, random), 'dragged');
        battle.stand[target].moved = true;
      }
      return;
    }
    case 50:
    case 200:
      done(confuse(fight, target));
      return;
    case 58:
      if (foe.species === one.species && stand.looks !== null) done(false);
      else {
        become(battle, side, {
          types: [...foe.types], ability: foe.ability, weight: foe.weight, stats: { ...foe.stats, hp: one.stats.hp }, moves: foe.moves.map(({ move: id }) => ({ move: id, pp: 5 })),
        });
        stand.stages = { ...rival.stages };
        tell(fight, 'transforms', { side });
        stand.looks = rival.looks ?? foe.species;
      }
      return;
    case 83:
      if (!last || NOT_CALLED.has(last.key) || one.moves.some((slot) => slot.move === last.id)) done(false);
      else {
        become(battle, side, { moves: one.moves.map((slot) => (slot.move === what.id ? { move: last.id, pp: 5 } : slot)) });
        tell(fight, 'learns', { side, move: last.id });
      }
      return;
    case 96: {
      const index = one.moves.findIndex((slot) => slot.move === what.id);
      if (!last || last.id === STRUGGLE || index < 0 || one.moves.some((slot) => slot.move === last.id)) done(false);
      else {
        one.moves[index] = { move: last.id, pp: last.pp };
        tell(fight, 'learns', { side, move: last.id });
      }
      return;
    }
    case 10:
      if (!last || NOT_CALLED.has(last.key)) done(false);
      else perform(fight, side, last, true);
      return;
    case 85:
      if (rival.seeded || foe.types.includes('grass')) done(false);
      else {
        rival.seeded = true;
        tell(fight, 'isSeeded', { side: target });
      }
      return;
    case 87:
      if (!last || !lastSlot || lastSlot.pp === 0 || rival.disabled) done(false);
      else {
        rival.disabled = { move: last.id, turns: 2 + Math.floor(random() * 4) };
        tell(fight, 'isDisabled', { side: target, move: last.id });
      }
      return;
    case 91:
      if (!last || !lastSlot || lastSlot.pp === 0 || rival.encore || last.key === 'encore') done(false);
      else {
        rival.encore = { move: last.id, turns: 3 + Math.floor(random() * 4) };
        tell(fight, 'isEncored', { side: target });
      }
      return;
    case 92: {
      const half = Math.max(1, Math.floor((one.hp + foe.hp) / 2));
      one.hp = Math.min(one.stats.hp, half);
      foe.hp = Math.min(foe.stats.hp, half);
      tell(fight, 'sharesPain');
      return;
    }
    case 95:
      stand.aimed = 2;
      tell(fight, 'aims', { side });
      return;
    case 101:
      if (!last || !lastSlot || lastSlot.pp === 0) done(false);
      else {
        lastSlot.pp = Math.max(0, lastSlot.pp - 2 - Math.floor(random() * 4));
        tell(fight, 'spites', { side: target, move: last.id });
      }
      return;
    case 107:
      if (rival.trapped) done(false);
      else {
        rival.trapped = true;
        tell(fight, 'isTrapped', { side: target });
      }
      return;
    case 108:
      if (foe.status !== 'sleep' || rival.nightmare) done(false);
      else {
        rival.nightmare = true;
        tell(fight, 'hasNightmare', { side: target });
      }
      return;
    case 110:
      if (one.types.includes('ghost')) {
        if (rival.cursed) done(false);
        else {
          rival.cursed = true;
          tell(fight, 'isCursed', { side: target });
          hurt(fight, side, one.stats.hp / 2);
        }
      } else {
        shift(fight, side, 'speed', -1);
        shift(fight, side, 'attack', 1);
        shift(fight, side, 'defense', 1);
      }
      return;
    case 114:
      rival.exposed = true;
      tell(fight, 'isExposed', { side: target });
      return;
    case 121:
      done(charm(fight, target));
      return;
    case 166:
      if (rival.tormented) done(false);
      else {
        rival.tormented = true;
        tell(fight, 'isTormented', { side: target });
      }
      return;
    case 176:
      if (rival.taunted > 0) done(false);
      else {
        rival.taunted = 2;
        tell(fight, 'isTaunted', { side: target });
      }
      return;
    case 178:
      if ((!one.item && !foe.item) || able(battle, target, 'sticky-hold')) done(false);
      else {
        [one.item, foe.item] = [foe.item, one.item];
        tell(fight, 'swapsItems', { side });
        eat(fight, side);
        eat(fight, target);
      }
      return;
    case 179:
      if (foe.ability === 'wonder-guard' || foe.ability === one.ability) done(false);
      else {
        become(battle, side, { ability: foe.ability });
        tell(fight, 'copiesAbility', { side, ability: foe.ability });
      }
      return;
    case 188:
      if (rival.yawn > 0 || !canCatch(fight, target, 'sleep')) done(false);
      else {
        rival.yawn = 2;
        tell(fight, 'yawns', { side: target });
      }
      return;
    case 192:
      if (one.ability === 'wonder-guard' || foe.ability === 'wonder-guard') done(false);
      else {
        const [mine, theirs] = [one.ability, foe.ability];
        become(battle, side, { ability: theirs });
        become(battle, target, { ability: mine });
        tell(fight, 'swapsAbilities', { side });
      }
      return;
    default:
      done(false);
  }
}

/** What one does for itself, or to the whole field. */
function doForItself(fight: Fight, side: Side, what: Move): void {
  const { battle, random } = fight;
  const target = other(side);
  const [one, foe, stand, rival, field] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target], battle.field[side]];
  const done = (ok: boolean) => {
    if (!ok) fail(fight, side);
  };
  const set = (key: 'reflect' | 'screen' | 'mist' | 'safeguard') => {
    if (field[key] > 0) return done(false);
    field[key] = SCREEN_TURNS;
    return tell(fight, `field.${key}`, { side });
  };
  if (what.stats) {
    for (const [stat, by] of Object.entries(what.stats)) shift(fight, side, stat as StageKey, by);
    if (what.key === 'minimize') stand.small = true;
    if (what.key === 'defense-curl') stand.curled = true;
    if (what.key === 'charge') stand.charged = 2;
    return;
  }
  const guard = (state: 'protecting' | 'enduring') => {
    // Whoever moves last has nothing to guard against.
    const holds = !rival.moved && random() < 0.5 ** stand.guards;
    if (!holds) {
      stand.guards = 0;
      done(false);
      return;
    }
    stand.guards += 1;
    stand[state] = true;
    tell(fight, state === 'protecting' ? 'protects' : 'braces', { side });
  };
  switch (what.fx) {
    case 26:
      for (const each of [stand, rival]) each.stages = newStand().stages;
      tell(fight, 'haze');
      return;
    case 31: {
      const types = [...new Set(one.moves.map((slot) => move(slot.move).type))].filter((type): type is PokemonType => type !== 'unknown' && !one.types.includes(type));
      if (types.length === 0) return done(false);
      const type = pick(types, random);
      become(battle, side, { types: [type] });
      return tell(fight, 'becomes', { side, type });
    }
    case 33:
      return done(heal(fight, side, one.stats.hp / 2, 'healed'));
    case 133: {
      const weather = weatherOf(battle);
      return done(heal(fight, side, one.stats.hp * (weather === null ? 1 / 2 : weather === 'sun' ? 2 / 3 : 1 / 4), 'healed'));
    }
    case 163: {
      const { stock } = stand;
      stand.stock = 0;
      return done(stock > 0 && heal(fight, side, one.stats.hp / [4, 2, 1][stock - 1], 'healed'));
    }
    case 161:
      if (stand.stock >= 3) return done(false);
      stand.stock += 1;
      return tell(fight, 'stocks', { side, hits: stand.stock });
    case 36:
      return set('screen');
    case 66:
      return set('reflect');
    case 47:
      return set('mist');
    case 125:
      return set('safeguard');
    case 38:
      if (one.hp === one.stats.hp || able(battle, side, 'insomnia', 'vital-spirit') || battle.stand.mine.uproar + battle.stand.foe.uproar > 0) return done(false);
      Object.assign(one, { hp: one.stats.hp, status: 'sleep', count: 3 });
      tell(fight, 'rests', { side });
      return eat(fight, side);
    case 48:
      if (stand.focused) return done(false);
      stand.focused = true;
      return tell(fight, 'focuses', { side });
    case 80: {
      const price = Math.floor(one.stats.hp / 4);
      if (stand.doll > 0 || one.hp <= price || price === 0) return done(false);
      one.hp -= price;
      stand.doll = price;
      stand.bound = 0;
      return tell(fight, 'makesDoll', { side });
    }
    case 84: {
      const calls = pick(allMoves().filter(({ key }) => !NOT_CALLED.has(key)), random);
      return perform(fight, side, calls, true);
    }
    case 86:
      return tell(fight, 'splashes');
    case 94: {
      const by = stand.hitBy === null ? null : move(stand.hitBy).type;
      const types = by && by !== 'unknown' ? ALL_TYPES.filter((type) => effectiveness(by, [type]) < 1 && !one.types.includes(type)) : [];
      if (types.length === 0) return done(false);
      const type = pick(types, random);
      become(battle, side, { types: [type] });
      return tell(fight, 'becomes', { side, type });
    }
    case 98:
    case 181: {
      if (what.fx === 98 && one.status !== 'sleep') return done(false);
      const pool = (what.fx === 98 ? one.moves : battle[side].filter((mate) => mate !== one).flatMap(({ moves }) => moves)).map((slot) => move(slot.move));
      const calls = pool.filter(({ key, fx }) => !NOT_CALLED.has(key) && !(fx in CHARGES) && key !== what.key);
      return calls.length === 0 ? done(false) : perform(fight, side, pick(calls, random), true);
    }
    case 99:
      stand.bonded = true;
      return tell(fight, 'wantsBond', { side });
    case 195:
      stand.grudge = true;
      return tell(fight, 'wantsGrudge', { side });
    case 103:
      for (const mate of battle[side]) if (what.key !== 'heal-bell' || mate.ability !== 'soundproof') Object.assign(mate, { status: null, count: 0 });
      stand.nightmare = false;
      return tell(fight, 'teamCured', { side });
    case 112:
      return guard('protecting');
    case 117:
      return guard('enduring');
    case 113:
      if (battle.field[target].spikes >= 3) return done(false);
      battle.field[target].spikes += 1;
      return tell(fight, 'laysSpikes', { side: target });
    case 115:
      if (stand.perish > 0 && rival.perish > 0) return done(false);
      for (const each of [side, target]) if (!able(battle, each, 'soundproof') && battle.stand[each].perish === 0) battle.stand[each].perish = 4;
      return tell(fight, 'perishSong');
    case 116:
      return done(setWeather(fight, 'sand', WEATHER_TURNS));
    case 137:
      return done(setWeather(fight, 'rain', WEATHER_TURNS));
    case 138:
      return done(setWeather(fight, 'sun', WEATHER_TURNS));
    case 165:
      return done(setWeather(fight, 'hail', WEATHER_TURNS));
    case 128: {
      const next = battle[side].findIndex(({ hp }, i) => hp > 0 && i !== battle.out[side]);
      return next < 0 ? done(false) : enter(fight, side, next, 'passes', true);
    }
    case 143:
      if (one.hp <= one.stats.hp / 2 || stand.stages.attack >= 6) return done(false);
      one.hp -= Math.floor(one.stats.hp / 2);
      stand.stages.attack = 6;
      return tell(fight, 'drums', { side });
    case 144:
      stand.stages = { ...rival.stages };
      return tell(fight, 'copiesStats', { side });
    case 174: {
      const SWIFT = 129;
      return perform(fight, side, move(SWIFT), true);
    }
    case 180:
      if (field.wish) return done(false);
      field.wish = { turns: 2, hp: Math.floor(one.stats.hp / 2) };
      return tell(fight, 'wishes', { side });
    case 182:
      if (stand.rooted) return done(false);
      stand.rooted = true;
      return tell(fight, 'roots', { side });
    case 184:
      stand.bouncing = true;
      return tell(fight, 'coats', { side });
    case 196:
      stand.snatching = true;
      return tell(fight, 'waitsToSnatch', { side });
    case 185:
      if (one.item || !stand.spent) return done(false);
      one.item = stand.spent;
      one.ate = false;
      stand.spent = null;
      return tell(fight, 'recycles', { side, item: one.item });
    case 193:
      if (!foe.moves.some((slot) => one.moves.some((mine) => mine.move === slot.move))) return done(false);
      stand.imprisoning = true;
      return tell(fight, 'imprisons', { side });
    case 194:
      return done(one.status !== 'sleep' && one.status !== 'freeze' && cure(fight, side));
    case 202:
      stand.mudded = true;
      return tell(fight, 'mudded');
    case 211:
      stand.wet = true;
      return tell(fight, 'wet');
    case 214:
      if (one.types.length === 1 && one.types[0] === 'normal') return done(false);
      become(battle, side, { types: ['normal'] });
      return tell(fight, 'becomes', { side, type: 'normal' });
    // Teleport, Follow Me and Helping Hand have nothing to do one against one.
    default:
      return done(false);
  }
}
const ALL_TYPES: readonly PokemonType[] = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel',
];

/** Another one of the same side takes the place of who is out. `passing`, it gets what Baton Pass hands over. */
export function enter(fight: Fight, side: Side, index: number, why: 'go' | 'dragged' | 'passes', passing = false): void {
  const { battle } = fight;
  const [leaving, stand] = [active(battle, side), battle.stand[side]];
  if (leaving.hp > 0 && leaving.ability === 'natural-cure') Object.assign(leaving, { status: null, count: 0 });
  if (leaving.status === 'toxic') leaving.count = 0;
  restore(battle, side);
  const next = newStand();
  if (passing) {
    const { stages, confused, focused, doll, seeded, rooted, cursed, perish, trapped, aimed } = stand;
    Object.assign(next, { stages, confused, focused, doll, seeded, rooted, cursed, perish, trapped, aimed });
  }
  // Whoever was held by it is free.
  const rival = battle.stand[other(side)];
  Object.assign(rival, { love: false, trapped: passing ? rival.trapped : false, bound: 0 });
  battle.stand[side] = next;
  battle.out[side] = index;
  tell(fight, why, { side });
  arrive(fight, side);
  adapt(fight);
}
