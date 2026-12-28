import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';

import { runMigrations, schemaVersion, sqliteDb } from '@/data/db/client';
import { MIGRATIONS } from '@/data/db/migrations';
import * as schema from '@/data/db/schema';

const tables = Object.values(schema).filter((value) => is(value, SQLiteTable)) as SQLiteTable[];

beforeAll(runMigrations);

it('reaches the last version, and running again changes nothing', () => {
  expect(schemaVersion()).toBe(MIGRATIONS.length);
  expect(runMigrations).not.toThrow();
});

it('creates exactly the tables Drizzle reads', () => {
  const created = sqliteDb.getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map(({ name }) => name);
  expect(created.sort()).toEqual(tables.map((table) => getTableName(table)).sort());
});

it.each(tables.map((table) => [getTableName(table), table] as const))('has the same columns in %s', (name, table) => {
  const created = sqliteDb.getAllSync<{ name: string; type: string; notnull: number }>(`PRAGMA table_info(${name})`);
  const expected = Object.values(getTableColumns(table)).map((column) => ({ name: column.name, type: column.getSQLType().toUpperCase(), notnull: Number(column.notNull) }));
  expect(created.map(({ name: column, type, notnull }) => ({ name: column, type, notnull }))).toEqual(expected);
  const indexes = sqliteDb.getAllSync<{ name: string; origin: string }>(`PRAGMA index_list(${name})`).filter(({ origin }) => origin === 'c');
  expect(indexes.map((index) => index.name).sort()).toEqual(getTableConfig(table).indexes.map((index) => index.config.name).sort());
});
