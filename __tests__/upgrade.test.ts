/** The phone's own path from 0.4: the migrations over a database with a game in it. */
import { runMigrations, schemaVersion, sqliteDb } from '@/data/db/client';
import { MIGRATIONS } from '@/data/db/migrations';
import { gameRepository } from '@/data/repositories/GameRepository';
import { attacksOf, fighterOf } from '@/domain/game/condition';
import { levelOf } from '@/domain/game/levels';

it('keeps the game of version 2: levels, places, bag and partner', () => {
  for (const sql of MIGRATIONS.slice(0, 2)) sqliteDb.execSync(sql);
  sqliteDb.execSync('PRAGMA user_version = 2;');
  sqliteDb.execSync("INSERT INTO profile (id, partner_id, city_id, started_at) VALUES ('singleton', 'p0', NULL, 1); INSERT INTO items (item, count) VALUES ('fire-stone', 2)");
  const game = [[258, 27, 0], [133, 9, 1], [133, 12, 2], [285, 40, 3], [290, 99, 35]];
  game.forEach(([species, level, place], i) =>
    sqliteDb.runSync(
      'INSERT INTO pokemon (id, species, exp, caught_at, caught_species, caught_level, box, slot) VALUES (?, ?, ?, 1, ?, 5, ?, ?)',
      [`p${i}`, species, level ** 3 + 1, species, Math.floor(place / 30), place % 30],
    ),
  );

  runMigrations();

  expect(schemaVersion()).toBe(MIGRATIONS.length);
  const owned = gameRepository.owned();
  expect(owned.map(({ species, exp, box, slot }) => [species, levelOf(species, exp), box * 30 + slot]).sort()).toEqual([[258, 27, 0], [133, 9, 1], [133, 12, 1], [285, 40, 3], [290, 99, 35]].sort());
  expect(gameRepository.bag()).toEqual({ 'fire-stone': 2 });
  expect(gameRepository.profile()).toMatchObject({ partnerId: 'p0', money: 3000 });
  for (const one of owned) {
    expect(fighterOf(one).hp).toBe(fighterOf(one).stats.hp);
    expect(attacksOf(one).length).toBeGreaterThan(0);
  }
});
