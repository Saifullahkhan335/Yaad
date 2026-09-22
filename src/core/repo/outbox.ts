import type { EntityKind, Id, OutboxEntry } from '@/core/models/types';
import { getDb } from '@/core/db';
import { newId } from '@/core/util/id';
import { nowIso } from '@/core/util/time';

/**
 * Every local write appends here. The sync layer drains it when a connection
 * is available; until then the queue is the record of what the server has not
 * seen yet, which is what makes "nothing is ever lost" true rather than a hope.
 */
export async function enqueue(
  entity: EntityKind,
  entityId: Id,
  op: 'upsert' | 'delete',
  revision: number,
  payload: unknown,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO outbox (id, entity, entity_id, op, revision, payload, created_at, attempts)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
    newId('o'),
    entity,
    entityId,
    op,
    revision,
    JSON.stringify(payload ?? null),
    nowIso(),
  );
}

type OutboxRow = {
  id: string;
  entity: EntityKind;
  entity_id: string;
  op: 'upsert' | 'delete';
  revision: number;
  payload: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
};

export async function listPending(limit = 100): Promise<OutboxEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<OutboxRow>(
    'SELECT * FROM outbox ORDER BY created_at ASC LIMIT ?',
    limit,
  );
  return rows.map((row) => ({
    id: row.id,
    entity: row.entity,
    entityId: row.entity_id,
    op: row.op,
    revision: row.revision,
    payload: row.payload,
    createdAt: row.created_at,
    attempts: row.attempts,
    lastError: row.last_error ?? undefined,
  }));
}

export async function countPending(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM outbox');
  return row?.count ?? 0;
}

export async function markSynced(ids: Id[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map(() => '?').join(',');
  await db.runAsync(`DELETE FROM outbox WHERE id IN (${placeholders})`, ...ids);
}

export async function markFailed(id: Id, error: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?',
    error,
    id,
  );
}
