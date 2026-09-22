import { getDb } from '@/core/db';
import { DEFAULT_SETTINGS } from '@/core/models/defaults';
import type { PendingCapture, Settings } from '@/core/models/types';

const SETTINGS_KEY = 'settings';

/** Merged with the defaults so a new setting never arrives as `undefined`. */
export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM kv WHERE key = ?',
    SETTINGS_KEY,
  );
  if (!row) return DEFAULT_SETTINGS;
  try {
    const stored = JSON.parse(row.value) as Partial<Settings>;
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      quietHours: { ...DEFAULT_SETTINGS.quietHours, ...stored.quietHours },
      relativeTimes: { ...DEFAULT_SETTINGS.relativeTimes, ...stored.relativeTimes },
      defaultFollowUp: { ...DEFAULT_SETTINGS.defaultFollowUp, ...stored.defaultFollowUp },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    SETTINGS_KEY,
    JSON.stringify(settings),
  );
}

export async function readKv<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function writeKv(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    JSON.stringify(value),
  );
}

/* ------------------------------------------------------- pending captures */

export async function savePendingCapture(capture: PendingCapture): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO pending_captures (id, created_at, data) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data`,
    capture.id,
    capture.createdAt,
    JSON.stringify(capture),
  );
}

export async function listPendingCaptures(): Promise<PendingCapture[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ data: string }>(
    'SELECT data FROM pending_captures ORDER BY created_at ASC',
  );
  return rows.map((row) => JSON.parse(row.data) as PendingCapture);
}

export async function removePendingCapture(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM pending_captures WHERE id = ?', id);
}
