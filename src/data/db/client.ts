import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as SQLite from 'expo-sqlite';

import { MIGRATIONS } from './migrations';
import * as schema from './schema';
import { UPGRADES } from './upgrades';

const DATABASE_NAME = 'stepdex.db';

export const sqliteDb = SQLite.openDatabaseSync(DATABASE_NAME);
export const db = drizzle(sqliteDb, { schema });

export function schemaVersion(): number {
  return sqliteDb.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
}

/**
 * Brings the database up to date; safe to run on every start. Each version is applied whole or
 * not at all, so a failure half-way leaves the previous version intact.
 */
export function runMigrations(): void {
  sqliteDb.execSync('PRAGMA journal_mode = WAL;');
  // Off by default in SQLite, and per connection: without it nothing cascades.
  sqliteDb.execSync('PRAGMA foreign_keys = ON;');

  for (let version = schemaVersion(); version < MIGRATIONS.length; version += 1) {
    sqliteDb.withTransactionSync(() => {
      sqliteDb.execSync(MIGRATIONS[version]);
      UPGRADES[version + 1]?.(sqliteDb);
      sqliteDb.execSync(`PRAGMA user_version = ${version + 1};`);
    });
  }
}
