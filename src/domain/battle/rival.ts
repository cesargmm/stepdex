import { blocked } from './attack';
import { Move, move } from './battledex';
import { chanceToHit, damageOf, matchup, powerOf, typeOf } from './damage';
import { canCatch } from './effects';
import type { Ailment } from './fighter';
import { active, Battle, Fight, other, Side, weatherOf } from './state';

/** How often a rival plays its best attack instead of any. */
export const SKILL = { trainer: 0.7, leader: 0.95, wild: 0.6 };
const MIDDLE_LUCK = 0.92;
const HURT = 0.45;
const VERY_HURT = 0.25;
const STATES: Record<number, Ailment> = { 2: 'sleep', 34: 'toxic', 67: 'poison', 68: 'paralysis', 168: 'burn', 188: 'sleep' };
const HEALS: ReadonlySet<number> = new Set([33, 133, 38, 180]);

/** A leader heals who is out when it is about to fall. */
export function wantsPotion(battle: Battle): boolean {
  const foe = active(battle, 'foe');
  return battle.potions > 0 && foe.hp > 0 && foe.hp / foe.stats.hp < VERY_HURT;
}

/** How good an attack looks now, in hundredths of the health of who gets it. */
function worth(fight: Fight, side: Side, what: Move): number {
  const { battle } = fight;
  const target = other(side);
  const [one, foe, stand, rival] = [active(battle, side), active(battle, target), battle.stand[side], battle.stand[target]];
  const health = one.hp / one.stats.hp;
  const asleep = one.status === 'sleep';
  if (what.fx === 98 || what.fx === 93) return asleep ? 60 : 0;
  if (asleep) return what.power > 0 ? 1 : 0;
  if (what.fx === 9 && foe.status !== 'sleep') return 0;
  if (what.fx === 159 && stand.settled) return 0;
  if (what.fx === 162) return stand.stock * 25;

  const effect = matchup(battle, side, typeOf(battle, side, what), target);
  const fixed = { 41: foe.hp / 2, 42: 40, 131: 20, 88: one.level, 89: one.level, 190: Math.max(0, foe.hp - one.hp) }[what.fx];
  const power = fixed === undefined ? powerOf(battle, side, what, () => 0.5) : 0;
  if (power > 0 || fixed !== undefined) {
    if (effect === 0) return 0;
    const hits = what.hits ? (what.hits[0] + what.hits[1]) / 2 : 1;
    const damage = (fixed ?? damageOf(battle, side, what, { power, luck: MIDDLE_LUCK }) * hits) * chanceToHit(battle, side, what);
    const done = Math.min(1, damage / foe.hp) * 100;
    const slow = [40, 76, 146, 152].includes(what.fx) && !(what.fx === 152 && weatherOf(battle) === 'sun') ? 0.5 : 1;
    const cost = what.fx === 8 ? (health < VERY_HURT ? 1 : 0.2) : what.fx === 81 && done < 100 ? 0.6 : what.fx === 171 ? 0.5 : what.fx === 27 ? 0.3 : 1;
    return done * slow * cost;
  }
  if (what.fx === 39) return foe.level > one.level ? 0 : 25;
  if (what.fx in STATES) return rival.doll === 0 && canCatch(fight, target, STATES[what.fx]) && !(what.key === 'thunder-wave' && effect === 0) ? 45 * chanceToHit(battle, side, what) : 0;
  if (HEALS.has(what.fx)) return health < HURT ? 70 : 0;
  if (what.fx === 85) return rival.seeded || foe.types.includes('grass') ? 0 : 38;
  if ([50, 119, 167, 200].includes(what.fx)) return rival.confused > 0 ? 0 : 32;
  if (what.stats) {
    const stages = Object.entries(what.stats);
    const own = stages.some(([, by]) => (by ?? 0) > 0);
    const done = stages.every(([stat, by]) => Math.abs((own ? stand : rival).stages[stat as 'attack']) >= 2 && Math.sign((own ? stand : rival).stages[stat as 'attack']) === Math.sign(by ?? 0));
    return done || health < 0.6 ? 0 : 20 + 8 * Math.abs(stages[0][1] ?? 0);
  }
  const field = battle.field[side];
  if (what.fx === 66) return field.reflect > 0 ? 0 : 28;
  if (what.fx === 36) return field.screen > 0 ? 0 : 28;
  if (what.fx === 113) return battle.field[target].spikes > 0 || battle[target].filter(({ hp }) => hp > 0).length < 2 ? 0 : 25;
  if (what.fx === 80) return stand.doll > 0 || health < 0.5 ? 0 : 26;
  if (what.fx === 112) return stand.guards > 0 ? 0 : 15;
  if ([90, 145].includes(what.fx)) return 22;
  if ([116, 137, 138, 165].includes(what.fx)) return battle.weather ? 0 : 18;
  if ([86, 154, 173, 177].includes(what.fx)) return 0;
  return 8;
}

/** The attack a side uses; null when it has none left. Better players make fewer mistakes. */
export function chooseAttack(fight: Fight, side: Side, skill: number): number | null {
  const { battle, random } = fight;
  const usable = active(battle, side).moves.filter((slot) => blocked(battle, side, slot) === null);
  if (usable.length === 0) return null;
  if (random() >= skill) return usable[Math.floor(random() * usable.length)].move;
  // A little doubt keeps it from being always the same.
  const scored = usable.map(({ move: id }) => ({ id, score: worth(fight, side, move(id)) * (0.9 + random() * 0.2) }));
  return scored.reduce((best, one) => (one.score > best.score ? one : best)).id;
}
