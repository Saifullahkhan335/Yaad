import { getDb } from '@/core/db';
import type { Id, Note } from '@/core/models/types';
import { searchKey } from '@/core/search/transliterate';
import { nowIso } from '@/core/util/time';

import { enqueue } from './outbox';

type Row = { data: string };

function hydrate(row: Row): Note {
  return JSON.parse(row.data) as Note;
}

function buildSearchKey(note: Note): string {
  const parts = [
    note.title,
    note.body,
    ...note.checklist.map((item) => item.text),
    note.transcript ?? '',
  ];
  return searchKey(parts.join(' '));
}

export async function listNotes(includeDeleted = false): Promise<Note[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    includeDeleted
      ? 'SELECT data FROM notes ORDER BY pinned DESC, updated_at DESC'
      : 'SELECT data FROM notes WHERE deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC',
  );
  return rows.map(hydrate);
}

export async function getNote(id: Id): Promise<Note | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT data FROM notes WHERE id = ?', id);
  return row ? hydrate(row) : undefined;
}

export async function saveNote(note: Note): Promise<Note> {
  const db = await getDb();
  const next: Note = { ...note, updatedAt: nowIso() };

  const existing = await db.getFirstAsync<{ revision: number }>(
    'SELECT revision FROM notes WHERE id = ?',
    next.id,
  );
  const revision = (existing?.revision ?? 0) + 1;

  await db.runAsync(
    `INSERT INTO notes (id, pinned, search_key, created_at, updated_at, deleted_at, revision, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       pinned = excluded.pinned,
       search_key = excluded.search_key,
       updated_at = excluded.updated_at,
       deleted_at = excluded.deleted_at,
       revision = excluded.revision,
       data = excluded.data`,
    next.id,
    next.pinned ? 1 : 0,
    buildSearchKey(next),
    next.createdAt,
    next.updatedAt,
    next.deletedAt ?? null,
    revision,
    JSON.stringify(next),
  );

  await enqueue('note', next.id, next.deletedAt ? 'delete' : 'upsert', revision, next);
  return next;
}

export async function deleteNote(id: Id): Promise<void> {
  const existing = await getNote(id);
  if (!existing) return;
  await saveNote({ ...existing, deletedAt: nowIso() });
}

export async function restoreNote(note: Note): Promise<Note> {
  const restored = { ...note };
  delete restored.deletedAt;
  return saveNote(restored);
}
