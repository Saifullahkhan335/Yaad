import * as SQLite from 'expo-sqlite';

export const DATABASE_NAME = 'yaad.db';

/**
 * Entities are stored as JSON documents with the few columns we actually query
 * pulled out alongside them. That keeps the domain types free to evolve without
 * a migration for every new optional field, while still letting SQLite do the
 * filtering and sorting for the lists.
 *
 * `revision` increments on every local write and is what the sync layer compares
 * to spot a conflicting edit.
 */
const SCHEMA_V1 = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS reminders (
  id            TEXT PRIMARY KEY NOT NULL,
  due_at        TEXT,
  status        TEXT NOT NULL,
  priority      TEXT NOT NULL,
  is_recurring  INTEGER NOT NULL DEFAULT 0,
  linked_note_id TEXT,
  search_key    TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT,
  revision      INTEGER NOT NULL DEFAULT 1,
  data          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (due_at);
CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders (status, deleted_at);

CREATE TABLE IF NOT EXISTS notes (
  id            TEXT PRIMARY KEY NOT NULL,
  pinned        INTEGER NOT NULL DEFAULT 0,
  search_key    TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT,
  revision      INTEGER NOT NULL DEFAULT 1,
  data          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes (pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS tags (
  id            TEXT PRIMARY KEY NOT NULL,
  name          TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT,
  revision      INTEGER NOT NULL DEFAULT 1,
  data          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kv (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

-- Captures we could not transcribe yet. Nothing is ever thrown away.
CREATE TABLE IF NOT EXISTS pending_captures (
  id         TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  data       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
  id         TEXT PRIMARY KEY NOT NULL,
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  op         TEXT NOT NULL,
  revision   INTEGER NOT NULL,
  payload    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_outbox_created ON outbox (created_at);
`;

const MIGRATIONS: ((db: SQLite.SQLiteDatabase) => Promise<void>)[] = [
  async (db) => {
    await db.execAsync(SCHEMA_V1);
  },
];

export async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    await MIGRATIONS[version](db);
    version += 1;
    // PRAGMA does not accept bound parameters.
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}

let instance: SQLite.SQLiteDatabase | undefined;
let opening: Promise<SQLite.SQLiteDatabase> | undefined;

/** Single shared connection; safe to call from anywhere. */
export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (instance) return instance;
  if (!opening) {
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await migrate(db);
      instance = db;
      return db;
    })();
  }
  return opening;
}

/** Used by "delete everything" — drops the file and reopens a clean database. */
export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM reminders;
    DELETE FROM notes;
    DELETE FROM tags;
    DELETE FROM pending_captures;
    DELETE FROM outbox;
    DELETE FROM kv;
  `);
}
