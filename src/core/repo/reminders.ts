import { getDb } from '@/core/db';
import type { Id, Reminder, ReminderStatus } from '@/core/models/types';
import { searchKey } from '@/core/search/transliterate';
import { nowIso } from '@/core/util/time';

import { enqueue } from './outbox';

type Row = { data: string; revision: number };

function hydrate(row: Row): Reminder {
  return JSON.parse(row.data) as Reminder;
}

/** Everything a search should be able to reach, flattened into one key. */
function buildSearchKey(reminder: Reminder): string {
  const parts = [
    reminder.title,
    reminder.body ?? '',
    reminder.context.note ?? '',
    reminder.context.person?.name ?? '',
    reminder.context.place?.name ?? '',
    reminder.transcript ?? '',
  ];
  return searchKey(parts.join(' '));
}

export async function listReminders(includeDeleted = false): Promise<Reminder[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    includeDeleted
      ? 'SELECT data, revision FROM reminders ORDER BY due_at IS NULL, due_at ASC'
      : 'SELECT data, revision FROM reminders WHERE deleted_at IS NULL ORDER BY due_at IS NULL, due_at ASC',
  );
  return rows.map(hydrate);
}

export async function getReminder(id: Id): Promise<Reminder | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>('SELECT data, revision FROM reminders WHERE id = ?', id);
  return row ? hydrate(row) : undefined;
}

export async function saveReminder(reminder: Reminder): Promise<Reminder> {
  const db = await getDb();
  const next: Reminder = { ...reminder, updatedAt: nowIso() };

  const existing = await db.getFirstAsync<{ revision: number }>(
    'SELECT revision FROM reminders WHERE id = ?',
    next.id,
  );
  const revision = (existing?.revision ?? 0) + 1;

  await db.runAsync(
    `INSERT INTO reminders
       (id, due_at, status, priority, is_recurring, linked_note_id, search_key,
        created_at, updated_at, deleted_at, revision, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       due_at = excluded.due_at,
       status = excluded.status,
       priority = excluded.priority,
       is_recurring = excluded.is_recurring,
       linked_note_id = excluded.linked_note_id,
       search_key = excluded.search_key,
       updated_at = excluded.updated_at,
       deleted_at = excluded.deleted_at,
       revision = excluded.revision,
       data = excluded.data`,
    next.id,
    next.dueAt ?? null,
    next.status,
    next.priority,
    next.repeatRule ? 1 : 0,
    next.linkedNoteId ?? null,
    buildSearchKey(next),
    next.createdAt,
    next.updatedAt,
    next.deletedAt ?? null,
    revision,
    JSON.stringify(next),
  );

  await enqueue('reminder', next.id, next.deletedAt ? 'delete' : 'upsert', revision, next);
  return next;
}

/** Soft delete, so an undo can bring it straight back and sync stays ordered. */
export async function deleteReminder(id: Id): Promise<void> {
  const existing = await getReminder(id);
  if (!existing) return;
  await saveReminder({ ...existing, deletedAt: nowIso(), status: 'archived' });
}

export async function restoreReminder(reminder: Reminder): Promise<Reminder> {
  const restored = { ...reminder };
  delete restored.deletedAt;
  return saveReminder(restored);
}

export async function countByStatus(status: ReminderStatus): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM reminders WHERE status = ? AND deleted_at IS NULL',
    status,
  );
  return row?.count ?? 0;
}
