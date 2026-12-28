import { itemOf, PINCH, treat } from '@/domain/game/items';

import { move, StageKey } from './battledex';
import type { Ailment } from './fighter';
import { able, active, become, Fight, Frame, holds, other, Side, Stand, tell, weatherOf } from './state';

/** The things that can happen to who is out, whatever causes them. Each says so and looks after what follows. */

const MOST = 6;
export const share = (fight: Fight, side: Side, parts: number): number => Math.max(1, Math.floor(active(fight.battle, side).stats.hp / parts));

export function faint(fight: Fight, side: Side): void {
  const stand = fight.battle.stand[side];
  if (active(fight.battle, side).hp > 0 || stand.fainted) return;
  stand.fainted = true;
  stand.doll = 0;
  tell(fight, 'faint', { side });
}

/** Takes health away; `why` is told after it has gone. Gives how much there was to take. */
export function hurt(fight: Fight, side: Side, amount: number, why?: string, more: Omit<Frame, 'key' | 'view'> = {}): number {
  const one = active(fight.battle, side);
  if (one.hp === 0) return 0;
  const taken = Math.min(one.hp, Math.max(1, Math.floor(amount)));
  one.hp -= taken;
  if (why) tell(fight, why, { side, hit: side, ...more });
  if (one.hp === 0) faint(fight, side);
  else eat(fight, side);
  return taken;
}

export function heal(fight: Fight, side: Side, amount: number, why?: string, more: Omit<Frame, 'key' | 'view'> = {}): boolean {
  const one = active(fight.battle, side);
  if (one.hp === 0 || one.hp === one.stats.hp) return false;
  one.hp = Math.min(one.stats.hp, one.hp + Math.max(1, Math.floor(amount)));
  if (why) tell(fight, why, { side, ...more });
  return true;
}

const PROOF: Record<Ailment | 'confusion', readonly string[]> = {
  burn: ['water-veil'], poison: ['immunity'], toxic: ['immunity'], paralysis: ['limber'], sleep: ['insomnia', 'vital-spirit'], freeze: ['magma-armor'], confusion: ['own-tempo'],
};

/** Whether a state could take hold, from its own or from the other side. */
export function canCatch(fight: Fight, side: Side, status: Ailment, own = false): boolean {
  const { battle } = fight;
  const one = active(battle, side);
  if (one.hp === 0 || one.status !== null || able(battle, side, ...PROOF[status])) return false;
  if (!own && battle.field[side].safeguard > 0) return false;
  if ((status === 'poison' || status === 'toxic') && one.types.some((type) => type === 'poison' || type === 'steel')) return false;
  if (status === 'burn' && one.types.includes('fire')) return false;
  if (status === 'freeze' && (one.types.includes('ice') || weatherOf(battle) === 'sun')) return false;
  return !(status === 'sleep' && (battle.stand.mine.uproar > 0 || battle.stand.foe.uproar > 0));
}

/** `by`: who did it, which Synchronize gives it back to. */
export function afflict(fight: Fight, side: Side, status: Ailment, by: Side | null = null): boolean {
  if (!canCatch(fight, side, status, by === side)) return false;
  const { battle, random } = fight;
  const one = active(battle, side);
  one.status = status;
  one.count = status === 'sleep' ? 2 + Math.floor(random() * 4) : 0;
  if (status === 'sleep') Object.assign(battle.stand[side], { locked: null, bide: null, uproar: 0 });
  tell(fight, `status.${status}`, { side });
  const back = able(battle, side, 'synchronize') && by !== null && by !== side && status !== 'sleep' && status !== 'freeze';
  eat(fight, side);
  if (back) afflict(fight, by, status === 'toxic' ? 'poison' : status, by === side ? side : null);
  return true;
}

export function cure(fight: Fight, side: Side, why = 'cured'): boolean {
  const one = active(fight.battle, side);
  if (one.status === null) return false;
  Object.assign(one, { status: null, count: 0 });
  fight.battle.stand[side].nightmare = false;
  tell(fight, why, { side });
  return true;
}

export function confuse(fight: Fight, side: Side, own = false): boolean {
  const { battle, random } = fight;
  const stand = battle.stand[side];
  if (active(battle, side).hp === 0 || stand.confused > 0 || able(battle, side, ...PROOF.confusion) || (!own && battle.field[side].safeguard > 0)) return false;
  stand.confused = 2 + Math.floor(random() * 4);
  tell(fight, 'confused', { side });
  eat(fight, side);
  return true;
}

/** Raises or lowers a stat. `by` the other side, what protects from it counts. False if nothing changed. */
export function shift(fight: Fight, side: Side, stat: StageKey, by: number, from: Side = side, quiet = false): boolean {
  const { battle } = fight;
  const { stages } = battle.stand[side];
  if (active(battle, side).hp === 0) return false;
  if (by < 0 && from !== side) {
    const kept = able(battle, side, 'clear-body', 'white-smoke') || (stat === 'accuracy' && able(battle, side, 'keen-eye')) || (stat === 'attack' && able(battle, side, 'hyper-cutter'));
    if (kept || battle.field[side].mist > 0) {
      if (!quiet) tell(fight, 'keepsStats', { side });
      return false;
    }
  }
  const next = Math.max(-MOST, Math.min(MOST, stages[stat] + by));
  if (next === stages[stat]) {
    if (!quiet) tell(fight, by > 0 ? 'stat.max' : 'stat.min', { side, stat });
    return false;
  }
  stages[stat] = next;
  tell(fight, `stat.${by > 0 ? (by > 1 ? 'rise2' : 'rise') : by < -1 ? 'fall2' : 'fall'}`, { side, stat });
  if (by < 0 && holds(battle, side, 'white-herb')) {
    for (const key of Object.keys(stages) as StageKey[]) stages[key] = Math.max(0, stages[key]);
    spend(fight, side);
  }
  return true;
}

/** What it carried is gone. */
function spend(fight: Fight, side: Side): void {
  const one = active(fight.battle, side);
  tell(fight, 'eats', { side, item: one.item ?? undefined });
  fight.battle.stand[side].spent = one.item;
  one.item = null;
  one.ate = true;
}

/** Uses what it carries, if now is the time. */
export function eat(fight: Fight, side: Side): void {
  const { battle, random } = fight;
  const [one, stand] = [active(battle, side), battle.stand[side]];
  const item = itemOf(one.item ?? '');
  if (!item?.berry || one.hp === 0) return;
  const half = one.hp <= one.stats.hp / 2;
  if (item.key === 'persim-berry' || (item.key === 'lum-berry' && one.status === null)) {
    if (stand.confused === 0) return;
    stand.confused = 0;
    spend(fight, side);
  } else if (item.key === 'mental-herb') {
    if (!stand.love) return;
    stand.love = false;
    spend(fight, side);
  } else if (item.key in PINCH) {
    if (one.hp > one.stats.hp / 4) return;
    const stat = PINCH[item.key];
    spend(fight, side);
    if (stat === 'critical') stand.focused = true;
    else shift(fight, side, stat, 1);
  } else if (item.key === 'leppa-berry') {
    if (!one.moves.some(({ pp }) => pp === 0)) return;
    one.moves = treat({ ...one, moves: one.moves }, { pp: 10 }, one.moves.findIndex(({ pp }) => pp === 0))?.moves ?? one.moves;
    spend(fight, side);
  } else if (item.remedy?.hp) {
    if (!half) return;
    spend(fight, side);
    heal(fight, side, item.remedy.hp, 'healed');
  } else if (item.remedy?.cures && treat(one, item.remedy)) {
    spend(fight, side);
    cure(fight, side);
    if (item.key === 'lum-berry') stand.confused = 0;
  }
}

export function setWeather(fight: Fight, kind: NonNullable<ReturnType<typeof weatherOf>>, turns: number): boolean {
  if (fight.battle.weather?.kind === kind) return false;
  fight.battle.weather = { kind, turns };
  tell(fight, `weather.${kind}`);
  adapt(fight);
  return true;
}

const CASTFORM = 351;
/** Castform dresses for the weather. */
export function adapt(fight: Fight): void {
  for (const side of ['mine', 'foe'] as const) {
    const one = active(fight.battle, side);
    if (one.species !== CASTFORM || one.hp === 0 || !able(fight.battle, side, 'forecast')) continue;
    const type = ({ rain: 'water', sun: 'fire', hail: 'ice', sand: 'normal' } as const)[weatherOf(fight.battle) ?? 'sand'];
    if (one.types[0] === type) continue;
    become(fight.battle, side, { types: [type] });
    tell(fight, 'becomes', { side, type });
  }
}

const ALWAYS = 9_999;
/** What happens when one comes out: what lies on the ground, and its ability. */
export function arrive(fight: Fight, side: Side): void {
  const { battle, random } = fight;
  const [one, foe] = [active(battle, side), other(side)];
  const { spikes } = battle.field[side];
  if (spikes > 0 && !one.types.includes('flying') && !able(battle, side, 'levitate')) hurt(fight, side, one.stats.hp / [8, 6, 4][spikes - 1], 'spikes');
  if (one.hp === 0) return;
  if (able(battle, side, 'trace') && active(battle, foe).hp > 0) {
    become(battle, side, { ability: active(battle, foe).ability });
    tell(fight, 'traces', { side, ability: one.ability });
  }
  const { ability } = one;
  const summons = ({ drizzle: 'rain', drought: 'sun', 'sand-stream': 'sand' } as const)[ability as 'drizzle'];
  if (summons) setWeather(fight, summons, ALWAYS);
  if (ability === 'intimidate' && active(battle, foe).hp > 0 && battle.stand[foe].doll === 0) {
    tell(fight, 'ability', { side, ability });
    shift(fight, foe, 'attack', -1, side);
  }
  if (ability === 'cloud-nine' || ability === 'air-lock' || ability === 'pressure') tell(fight, 'ability', { side, ability });
  adapt(fight);
  eat(fight, side);
}

/** The last attack of the one across, if there is one it could copy. */
export const lastOf = (stand: Stand) => (stand.lastMove === null ? null : move(stand.lastMove));
