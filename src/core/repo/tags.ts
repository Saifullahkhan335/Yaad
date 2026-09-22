import { getDb } from '@/core/db';
import type { Id, Tag } from '@/core/models/types';
import { nowIso } from '@/core/util/time';

import { enqueue } from './outbox';

type Row = { data: string };

export async function listTags(): Promise<Tag[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    'SELECT data FROM tags WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC',
  );
  return rows.map((row) => JSON.parse(row.data) as Tag);
}

export async function saveTag(tag: Tag): Promise<Tag> {
  const db = await getDb();
  const next: Tag = { ...tag, updatedAt: nowIso() };
  const existing = await db.getFirstAsync<{ revision: number }>(
    'SELECT revision FROM tags WHERE id = ?',
    next.id,
  );
  const revision = (existing?.revision ?? 0) + 1;

  await db.runAsync(
    `INSERT INTO tags (id, name, updated_at, deleted_at, revision, data)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       updated_at = excluded.updated_at,
       deleted_at = excluded.deleted_at,
       revision = excluded.revision,
       data = excluded.data`,
    next.id,
    next.name,
    next.updatedAt,
    next.deletedAt ?? null,
    revision,
    JSON.stringify(next),
  );
  await enqueue('tag', next.id, next.deletedAt ? 'delete' : 'upsert', revision, next);
  return next;
}

export async function deleteTag(id: Id): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT data FROM tags WHERE id = ?', id);
  if (!row) return;
  const tag = JSON.parse(row.data) as Tag;
  await saveTag({ ...tag, deletedAt: nowIso() });
}
