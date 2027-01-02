import { getTableColumns, getTableName } from 'drizzle-orm';

import { forgetCells } from '@/data/cellsCache';
import { notifyChanged } from '@/data/changes';
import { schemaVersion, sqliteDb } from '@/data/db/client';
import * as schema from '@/data/db/schema';
import { upgradeFrom } from '@/data/db/upgrades';

const FORMAT = 'stepdex-backup';

/** Every table, the ones others point to first. */
const TABLES = [
  schema.appSettings,
  schema.profile,
  schema.cities,
  schema.zones,
  schema.cells,
  schema.landmarks,
  schema.gyms,
  schema.habitats,
  schema.pokemon,
  schema.boxes,
  schema.team,
  schema.challenges,
  schema.dexEntries,
  schema.encounters,
  schema.items,
  schema.bases,
  schema.placed,
  schema.decorations,
  schema.dailySteps,
  schema.walkBatches,
].map((table) => ({ name: getTableName(table), columns: Object.values(getTableColumns(table)).map((column) => column.name) }));

type Value = string | number | null;
type Row = Record<string, Value>;

export interface Backup {
  format: typeof FORMAT;
  /** Of the database it came from. */
  version: number;
  exportedAt: number;
  tables: Record<string, Row[]>;
}

/** Why a file is not restored: not one of ours, or from a later version of the app. */
export type BackupProblem = 'invalid' | 'newer';

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && Object.values(value).every((v) => v === null || typeof v === 'string' || typeof v === 'number');

/** Reads a backup file without touching anything. */
export function parseBackup(text: string): Backup | BackupProblem {
  let data: Partial<Backup> | null;
  try {
    data = JSON.parse(text) as Partial<Backup> | null;
  } catch {
    return 'invalid';
  }
  if (data?.format !== FORMAT || typeof data.version !== 'number' || typeof data.tables !== 'object' || data.tables === null) return 'invalid';
  if (data.version > schemaVersion()) return 'newer';
  const tables = data.tables;
  const complete = TABLES.every(({ name }) => tables[name] === undefined || (Array.isArray(tables[name]) && tables[name].every(isRow)));
  return complete && tables.profile?.length ? (data as Backup) : 'invalid';
}

function clear(): void {
  for (const { name } of [...TABLES].reverse()) sqliteDb.runSync(`DELETE FROM ${name}`);
}

export const backupRepository = {
  export: (now: number): Backup => ({
    format: FORMAT,
    version: schemaVersion(),
    exportedAt: now,
    tables: Object.fromEntries(TABLES.map(({ name }) => [name, sqliteDb.getAllSync<Row>(`SELECT * FROM ${name}`)])),
  }),

  /** Replaces everything with the backup, or leaves everything as it was if any row does not fit. */
  restore(backup: Backup): void {
    sqliteDb.withTransactionSync(() => {
      clear();
      for (const { name, columns } of TABLES) {
        for (const row of backup.tables[name] ?? []) {
          // Only known columns: their names go into the SQL. A missing one takes its default.
          const used = columns.filter((column) => row[column] !== undefined);
          const slots = used.map(() => '?').join(', ');
          sqliteDb.runSync(`INSERT INTO ${name} (${used.join(', ')}) VALUES (${slots})`, used.map((column) => row[column]));
        }
      }
      upgradeFrom(backup.version, sqliteDb);
    });
    forgetCells();
    notifyChanged();
  },

  deleteEverything(): void {
    sqliteDb.withTransactionSync(clear);
    forgetCells();
    notifyChanged();
  },
};
