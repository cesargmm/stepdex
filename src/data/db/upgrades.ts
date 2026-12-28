import type { SQLiteDatabase } from 'expo-sqlite';

import { newPersonality } from '@/domain/battle/fighter';
import { fromCubes } from '@/domain/game/levels';

/** What a version needs besides its SQL, by the version it gives. Also for the copies that come from before it. */
export const UPGRADES: Record<number, (db: SQLiteDatabase) => void> = {
  /** Every species grew alike: each keeps its level on its own curve. And the equal ones go to one slot. */
  3: (db) => {
    const rows = db.getAllSync<{ id: string; species: number; exp: number; shiny: number; box: number; slot: number }>(
      'SELECT id, species, exp, shiny, box, slot FROM pokemon ORDER BY box, slot',
    );
    const places = new Map<string, { box: number; slot: number }>();
    for (const { id, species, exp, shiny, box, slot } of rows) {
      const key = `${species}:${shiny}`;
      const place = places.get(key) ?? { box, slot };
      places.set(key, place);
      db.runSync('UPDATE pokemon SET exp = ?, personality = ?, box = ?, slot = ? WHERE id = ?', [fromCubes(species, exp), newPersonality(Math.random), place.box, place.slot, id]);
    }
  },
};

/** Everything a game from `version` lacks. */
export function upgradeFrom(version: number, db: SQLiteDatabase): void {
  for (const [to, upgrade] of Object.entries(UPGRADES)) if (version < Number(to)) upgrade(db);
}
