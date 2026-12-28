import { TYPE_ITEMS } from '@/domain/game/items';
import type { PokemonType } from '@/domain/pokedex';

import { Move, MoveType, StageKey } from './battledex';
import { Fighter, isSpecial } from './fighter';
import { able, active, Battle, holds, other, Side, weatherOf } from './state';
import { effectiveness } from './typeChart';

const SAME_TYPE = 1.5;
/** An attack does between this and all of its damage. */
export const LEAST_LUCK = 0.85;
/** With a third of its health left, these make the attacks of a type half stronger. */
const PINCHED: Record<string, PokemonType> = { overgrow: 'grass', blaze: 'fire', torrent: 'water', swarm: 'bug' };
const WEATHER_TYPE = { rain: 'water', sun: 'fire', sand: 'rock', hail: 'ice' } as const;

const factor = (stage: number, base = 2): number => (stage >= 0 ? (base + stage) / base : base / (base - stage));
export const staged = (battle: Battle, side: Side, stat: StageKey): number => factor(battle.stand[side].stages[stat], stat === 'accuracy' || stat === 'evasion' ? 3 : 2);

export function speedOf(battle: Battle, side: Side): number {
  const [one, weather] = [active(battle, side), weatherOf(battle)];
  const quick = (weather === 'rain' && able(battle, side, 'swift-swim')) || (weather === 'sun' && able(battle, side, 'chlorophyll'));
  return one.stats.speed * staged(battle, side, 'speed') * (quick ? 2 : 1) * (one.status === 'paralysis' ? 0.25 : 1);
}

/** The type an attack has this time. */
export function typeOf(battle: Battle, side: Side, { key, type }: Move): MoveType {
  if (key === 'hidden-power') return active(battle, side).hidden.type;
  const weather = weatherOf(battle);
  return key === 'weather-ball' && weather ? WEATHER_TYPE[weather] : type;
}

/** How much a type does to who is out, with what its ability makes useless. */
export function matchup(battle: Battle, side: Side, type: MoveType, target: Side): number {
  const [one, stand] = [active(battle, target), battle.stand[target]];
  const seen = stand.exposed && (type === 'normal' || type === 'fighting');
  const effect = effectiveness(type, seen ? one.types.filter((own) => own !== 'ghost') : one.types);
  if (type === 'ground' && able(battle, target, 'levitate')) return 0;
  if (type !== 'unknown' && side !== target && able(battle, target, 'wonder-guard') && effect <= 1) return 0;
  return effect;
}

const attackItems = (one: Fighter, type: MoveType, special: boolean): number => {
  const { item, species } = one;
  if (!item) return 1;
  if (!special && item === 'choice-band') return 1.5;
  if (special && item === 'light-ball' && species === 25) return 2;
  if (!special && item === 'thick-club' && (species === 104 || species === 105)) return 2;
  return TYPE_ITEMS[item] === type ? 1.1 : 1;
};

export interface Blow {
  power: number;
  critical?: boolean;
  /** LEAST_LUCK–1. */
  luck?: number;
  /** On top of everything: a doubled attack, one cut down... */
  times?: number;
}

/** Generation III's formula, whole. */
export function damageOf(battle: Battle, side: Side, attack: Move, { power, critical = false, luck = 1, times = 1 }: Blow): number {
  const target = other(side);
  const [one, foe, weather] = [active(battle, side), active(battle, target), weatherOf(battle)];
  const type = typeOf(battle, side, attack);
  const effect = matchup(battle, side, type, target);
  if (effect === 0) return 0;
  const special = isSpecial(type);
  const [hits, guards]: [StageKey, StageKey] = special ? ['spAttack', 'spDefense'] : ['attack', 'defense'];
  const [mine, theirs] = [battle.stand[side].stages[hits], battle.stand[target].stages[guards]];
  let strength = one.stats[hits as 'attack'] * attackItems(one, type, special) * factor(critical ? Math.max(0, mine) : mine);
  let guard = foe.stats[guards as 'defense'] * factor(critical ? Math.min(0, theirs) : theirs);
  if (!special) {
    if (able(battle, side, 'huge-power', 'pure-power')) strength *= 2;
    if (able(battle, side, 'hustle') || (able(battle, side, 'guts') && one.status !== null)) strength *= 1.5;
    if (able(battle, target, 'marvel-scale') && foe.status !== null) guard *= 1.5;
    if (foe.item === 'metal-powder' && foe.species === 132) guard *= 2;
    // Self-Destruct and Explosion.
    if (attack.fx === 8) guard /= 2;
  }
  if ((type === 'fire' || type === 'ice') && able(battle, target, 'thick-fat')) strength /= 2;
  let force = power;
  if (PINCHED[one.ability] === type && one.hp <= one.stats.hp / 3) force *= 1.5;
  const stands = [battle.stand.mine, battle.stand.foe];
  if ((type === 'electric' && stands.some(({ mudded }) => mudded)) || (type === 'fire' && stands.some(({ wet }) => wet))) force /= 2;

  let damage = ((Math.floor((2 * one.level) / 5) + 2) * force * strength) / Math.max(1, guard) / 50;
  if (!special && one.status === 'burn' && !able(battle, side, 'guts')) damage /= 2;
  if (!critical && battle.field[target][special ? 'screen' : 'reflect'] > 0) damage /= 2;
  if ((weather === 'rain' && type === 'water') || (weather === 'sun' && type === 'fire')) damage *= 1.5;
  if ((weather === 'rain' && type === 'fire') || (weather === 'sun' && type === 'water')) damage /= 2;
  if (attack.key === 'solar-beam' && weather !== null && weather !== 'sun') damage /= 2;
  if (type === 'fire' && battle.stand[side].onFire) damage *= 1.5;
  damage += 2;
  if (type === 'electric' && battle.stand[side].charged > 0) damage *= 2;
  if (one.types.includes(type as PokemonType)) damage *= SAME_TYPE;
  return Math.max(1, Math.floor(damage * (critical ? 2 : 1) * times * effect * luck));
}

/** The power of the attacks that do not always have the same. `random` gives 0–1. */
export function powerOf(battle: Battle, side: Side, attack: Move, random: () => number): number {
  const [one, foe, stand] = [active(battle, side), active(battle, other(side)), battle.stand[side]];
  switch (attack.key) {
    case 'flail':
    case 'reversal': {
      const left = Math.floor((one.hp * 48) / one.stats.hp);
      return left <= 1 ? 200 : left <= 4 ? 150 : left <= 9 ? 100 : left <= 16 ? 80 : left <= 32 ? 40 : 20;
    }
    case 'eruption':
    case 'water-spout':
      return Math.max(1, Math.floor((150 * one.hp) / one.stats.hp));
    // Nobody here is anything but fond of who walks with them.
    case 'return':
      return 102;
    case 'frustration':
      return 1;
    case 'hidden-power':
      return one.hidden.power;
    case 'weather-ball':
      return weatherOf(battle) ? 100 : 50;
    case 'magnitude': {
      const draw = random() * 100;
      return [[5, 10], [15, 30], [35, 50], [65, 70], [85, 90], [95, 110], [101, 150]].find(([until]) => draw < until)?.[1] ?? 70;
    }
    case 'low-kick': {
      const kilos = foe.weight / 10;
      return kilos < 10 ? 20 : kilos < 25 ? 40 : kilos < 50 ? 60 : kilos < 100 ? 80 : kilos < 200 ? 100 : 120;
    }
    case 'rollout':
    case 'ice-ball':
      return 30 * 2 ** Math.min(4, stand.locked?.count ?? 0) * (stand.curled ? 2 : 1);
    case 'fury-cutter':
      return 10 * 2 ** Math.min(4, stand.cuts);
    case 'spit-up':
      return 100 * stand.stock;
    case 'facade':
      return one.status !== null && one.status !== 'sleep' && one.status !== 'freeze' ? 140 : 70;
    default:
      return attack.power;
  }
}

/** 0–1. */
export function chanceToHit(battle: Battle, side: Side, attack: Move): number {
  const target = other(side);
  const weather = weatherOf(battle);
  let { accuracy } = attack;
  if (attack.key === 'thunder') accuracy = weather === 'rain' ? undefined : weather === 'sun' ? 50 : accuracy;
  if (accuracy === undefined || battle.stand[side].aimed > 0) return 1;
  const evasion = battle.stand[target].exposed ? Math.min(0, battle.stand[target].stages.evasion) : battle.stand[target].stages.evasion;
  let chance = (accuracy / 100) * factor(Math.max(-6, Math.min(6, battle.stand[side].stages.accuracy - evasion)), 3);
  if (able(battle, side, 'compound-eyes')) chance *= 1.3;
  if (able(battle, side, 'hustle') && !isSpecial(typeOf(battle, side, attack)) && attack.power > 0) chance *= 0.8;
  if (weather === 'sand' && able(battle, target, 'sand-veil')) chance *= 0.8;
  if (holds(battle, target, 'bright-powder')) chance *= 0.9;
  return Math.min(1, chance);
}
