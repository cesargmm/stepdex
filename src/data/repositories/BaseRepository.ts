import { and, asc, count, eq, sql } from 'drizzle-orm';

import { notifyChanged } from '@/data/changes';
import { db, sqliteDb } from '@/data/db/client';
import { bases, cities, decorations, placed, profile } from '@/data/db/schema';
import { decorationOf, fits, MOST_PLACED, Placed, roomFor, roomOf, WELCOME } from '@/domain/base/decorations';
import { pointsFor, pointsPrice, TROPHIES } from '@/domain/battle/tower';
import type { Cell } from '@/domain/city/hexGrid';
import type { Terrain } from '@/domain/city/terrain';
import { basesAt } from '@/domain/game/trainer';
import { uuid } from '@/utils/uuid';

export interface Base extends Cell {
  id: string;
  cityId: string;
  city: string;
  room: string;
}
export interface PlacedRow extends Placed {
  id: string;
}
export interface Tower {
  points: number;
  streak: number;
  best: number;
}
/** What a win in the tower gives. */
export interface TowerPrize {
  points: number;
  streak: number;
  trophy: string | null;
}
/** How many of each decoration. */
export type Attic = Record<string, number>;

const COLUMNS = { id: bases.id, cityId: bases.cityId, city: cities.name, q: bases.q, r: bases.r, room: bases.room };

function give(decoration: string, amount = 1): void {
  db.insert(decorations).values({ decoration, count: amount }).onConflictDoUpdate({ target: decorations.decoration, set: { count: sql`${decorations.count} + ${amount}` } }).run();
}
/** There is always a profile by the time there is a tower to go to. */
const saveTower = (changes: Partial<{ towerPoints: number; towerStreak: number; towerBest: number }>): void => void db.update(profile).set(changes).run();

/** The secret bases, what the user has to decorate them, and the Battle Tower, where it comes from. */
export const baseRepository = {
  /** All of them, whatever their city, the oldest first. */
  list: (): Base[] => db.select(COLUMNS).from(bases).innerJoin(cities, eq(cities.id, bases.cityId)).orderBy(asc(bases.createdAt)).all(),

  base: (id: string): Base | null => db.select(COLUMNS).from(bases).innerJoin(cities, eq(cities.id, bases.cityId)).where(eq(bases.id, id)).get() ?? null,

  /** Sets up a base on a cell. Null when the trainer's level does not give any more, or there is one already. The first brings something to put in it. */
  create(cityId: string, { q, r, terrain }: Cell & { terrain: Terrain }, level: number, now: number): string | null {
    const all = this.list();
    if (all.length >= basesAt(level) || all.some((one) => one.cityId === cityId && one.q === q && one.r === r)) return null;
    const id = uuid();
    sqliteDb.withTransactionSync(() => {
      db.insert(bases).values({ id, cityId, q, r, room: roomFor(terrain), createdAt: now }).run();
      if (Object.keys(this.owned()).length === 0) for (const key of WELCOME) give(key);
    });
    notifyChanged();
    return id;
  },

  /** Everything in it goes back to what the user has. */
  remove(id: string): void {
    db.delete(bases).where(eq(bases.id, id)).run();
    notifyChanged();
  },

  // --- Decorating

  placed: (baseId: string): PlacedRow[] =>
    db.select({ id: placed.id, key: placed.decoration, x: placed.x, y: placed.y }).from(placed).where(eq(placed.baseId, baseId)).all(),

  owned: (): Attic => Object.fromEntries(db.select().from(decorations).all().map(({ decoration, count: n }) => [decoration, n])),

  /** What is not in any base. */
  free(): Attic {
    const used = new Map(db.select({ key: placed.decoration, n: count() }).from(placed).groupBy(placed.decoration).all().map(({ key, n }) => [key, n]));
    return Object.fromEntries(Object.entries(this.owned()).map(([key, n]) => [key, n - (used.get(key) ?? 0)]).filter(([, n]) => Number(n) > 0));
  },

  /** Puts something in a base, or moves what was there already (`id`). False if it does not fit, or there is none left. */
  place(baseId: string, one: Placed, id?: string): boolean {
    const base = this.base(baseId);
    const others = this.placed(baseId).filter((other) => other.id !== id);
    if (!base || !fits(roomOf(base.room), others, one)) return false;
    if (id !== undefined) db.update(placed).set({ x: one.x, y: one.y }).where(and(eq(placed.id, id), eq(placed.baseId, baseId))).run();
    else {
      if (others.length >= MOST_PLACED || !this.free()[one.key]) return false;
      db.insert(placed).values({ id: uuid(), baseId, decoration: one.key, x: one.x, y: one.y }).run();
    }
    notifyChanged();
    return true;
  },

  take(id: string): void {
    db.delete(placed).where(eq(placed.id, id)).run();
    notifyChanged();
  },

  // --- Battle Tower

  tower(): Tower {
    const row = db.select({ points: profile.towerPoints, streak: profile.towerStreak, best: profile.towerBest }).from(profile).get();
    return row ?? { points: 0, streak: 0, best: 0 };
  },

  /** One more win, with its points, and its trophy the first time the streak gets that far. */
  winTower(): TowerPrize {
    const { points: before, streak: wins, best } = this.tower();
    const streak = wins + 1;
    const points = pointsFor(streak);
    const trophy = streak > best ? (TROPHIES.find(([needed]) => needed === streak)?.[1] ?? null) : null;
    sqliteDb.withTransactionSync(() => {
      saveTower({ towerPoints: before + points, towerStreak: streak, towerBest: Math.max(best, streak) });
      if (trophy) give(trophy);
    });
    notifyChanged();
    return { points, streak, trophy };
  },

  loseTower(): void {
    saveTower({ towerStreak: 0 });
    notifyChanged();
  },

  /** False without enough points, or if it is only won. */
  buy(key: string): boolean {
    const what = decorationOf(key);
    const { points } = this.tower();
    if (!what || what.price === 0 || pointsPrice(what) > points) return false;
    sqliteDb.withTransactionSync(() => {
      saveTower({ towerPoints: points - pointsPrice(what) });
      give(key);
    });
    notifyChanged();
    return true;
  },
};
