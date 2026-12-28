/**
 * Jest stand-in for expo-sqlite backed by Node's built-in SQLite, so repositories and
 * imports run against a real in-memory database in tests. Implements the part of the
 * sync API the app and Drizzle's expo-sqlite driver use.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');

type Params = unknown[];

function normalise(params: Params): unknown[] {
  const flat = params.length === 1 && Array.isArray(params[0]) ? (params[0] as unknown[]) : params;
  return flat.map((value) => (typeof value === 'boolean' ? Number(value) : value === undefined ? null : value));
}

export function openDatabaseSync(_name: string) {
  const database = new DatabaseSync(':memory:');

  const prepareSync = (source: string) => {
    const run = (params: Params) => {
      const statement = database.prepare(source);
      const bound = normalise(params);
      const readsRows = statement.columns().length > 0;
      let objects: Record<string, unknown>[] = [];
      let result = { changes: 0, lastInsertRowid: 0 };
      if (readsRows) objects = statement.all(...bound).map((row: object) => ({ ...row }));
      else result = statement.run(...bound);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
        getAllSync: () => objects,
        getFirstSync: () => objects[0] ?? null,
      };
    };
    return {
      executeSync: (...params: Params) => run(params),
      executeForRawResultSync: (...params: Params) => {
        const statement = database.prepare(source);
        statement.setReturnArrays(true);
        const rows = statement.columns().length > 0 ? statement.all(...normalise(params)) : [];
        return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
      },
      finalizeSync: () => {},
    };
  };

  return {
    prepareSync,
    execSync: (source: string) => database.exec(source),
    runSync: (source: string, ...params: Params) => prepareSync(source).executeSync(...params),
    getAllSync: (source: string, ...params: Params) => prepareSync(source).executeSync(...params).getAllSync(),
    getFirstSync: (source: string, ...params: Params) => prepareSync(source).executeSync(...params).getFirstSync(),
    withTransactionSync: (task: () => void) => {
      database.exec('BEGIN');
      try {
        task();
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
    closeSync: () => database.close(),
    serializeSync: () => new Uint8Array(),
  };
}
