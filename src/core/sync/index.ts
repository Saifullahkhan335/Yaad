import * as Network from 'expo-network';

import type { Note, Reminder, SyncState, Tag } from '@/core/models/types';
import { getDb } from '@/core/db';
import { listPending, markFailed, markSynced, countPending } from '@/core/repo/outbox';
import { readKv, writeKv } from '@/core/repo/settings';
import { nowIso } from '@/core/util/time';

/**
 * Sync is deliberately thin and pluggable.
 *
 * Yaad is offline-first: reads and writes never wait on the network, and the
 * outbox is drained opportunistically. Point `EXPO_PUBLIC_SYNC_URL` at a
 * backend that implements the two calls below and sync starts working; with no
 * URL set the app is local-only and says so in the account screen, rather than
 * pretending to back anything up.
 *
 *   POST {base}/push  { changes: OutboxEntry[] }        -> { accepted: string[], conflicts: Conflict[] }
 *   GET  {base}/pull?since=<iso>                        -> { reminders, notes, tags, serverTime }
 */

const BASE_URL = process.env.EXPO_PUBLIC_SYNC_URL;
const LAST_SYNC_KEY = 'sync:lastSyncedAt';

export type Conflict = {
  entity: 'reminder' | 'note' | 'tag';
  entityId: string;
  /** What the server holds, for the "this changed in two places" sheet. */
  remote: Reminder | Note | Tag;
  localRevision: number;
  remoteRevision: number;
};

export function isSyncConfigured(): boolean {
  return Boolean(BASE_URL);
}

export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return Boolean(state.isConnected && state.isInternetReachable !== false);
  } catch {
    // If we cannot tell, assume we are online and let the request decide.
    return true;
  }
}

export async function readSyncState(): Promise<SyncState> {
  const pending = await countPending();
  const lastSyncedAt = await readKv<string | undefined>(LAST_SYNC_KEY, undefined);
  if (!isSyncConfigured()) return { status: 'idle', pending, lastSyncedAt };
  const online = await isOnline();
  return { status: online ? 'idle' : 'offline', pending, lastSyncedAt };
}

export type SyncResult = {
  state: SyncState;
  conflicts: Conflict[];
  pulled: { reminders: Reminder[]; notes: Note[]; tags: Tag[] };
};

const EMPTY_PULL = { reminders: [], notes: [], tags: [] };

/**
 * Pushes the outbox, then pulls anything newer. Returns conflicts for the UI to
 * resolve rather than silently picking a winner — losing an edit quietly is the
 * one thing an offline-first app must never do.
 */
export async function runSync(): Promise<SyncResult> {
  const pending = await countPending();
  const lastSyncedAt = await readKv<string | undefined>(LAST_SYNC_KEY, undefined);

  if (!BASE_URL) {
    return { state: { status: 'idle', pending, lastSyncedAt }, conflicts: [], pulled: EMPTY_PULL };
  }
  if (!(await isOnline())) {
    return {
      state: { status: 'offline', pending, lastSyncedAt },
      conflicts: [],
      pulled: EMPTY_PULL,
    };
  }

  const conflicts: Conflict[] = [];

  try {
    const changes = await listPending(200);
    if (changes.length > 0) {
      const response = await fetch(`${BASE_URL}/push`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          changes: changes.map((entry) => ({ ...entry, payload: JSON.parse(entry.payload) })),
        }),
      });
      if (!response.ok) throw new Error(`push-${response.status}`);
      const body = (await response.json()) as { accepted?: string[]; conflicts?: Conflict[] };
      await markSynced(body.accepted ?? []);
      conflicts.push(...(body.conflicts ?? []));

      // Anything neither accepted nor conflicting stays queued with a bumped
      // attempt count, so a persistent failure is visible instead of silent.
      const settled = new Set([
        ...(body.accepted ?? []),
        ...(body.conflicts ?? []).map((conflict) => conflict.entityId),
      ]);
      for (const entry of changes) {
        if (!settled.has(entry.id) && !settled.has(entry.entityId)) {
          await markFailed(entry.id, 'not-acknowledged');
        }
      }
    }

    const since = lastSyncedAt ? `?since=${encodeURIComponent(lastSyncedAt)}` : '';
    const pullResponse = await fetch(`${BASE_URL}/pull${since}`);
    if (!pullResponse.ok) throw new Error(`pull-${pullResponse.status}`);
    const pulled = (await pullResponse.json()) as Partial<SyncResult['pulled']>;

    const at = nowIso();
    await writeKv(LAST_SYNC_KEY, at);

    return {
      state: { status: 'idle', pending: await countPending(), lastSyncedAt: at },
      conflicts,
      pulled: {
        reminders: pulled.reminders ?? [],
        notes: pulled.notes ?? [],
        tags: pulled.tags ?? [],
      },
    };
  } catch (error) {
    return {
      state: {
        status: 'error',
        pending: await countPending(),
        lastSyncedAt,
        lastError: error instanceof Error ? error.message : 'sync-failed',
      },
      conflicts,
      pulled: EMPTY_PULL,
    };
  }
}

/* ------------------------------------------------------------------ export */

export type ExportBundle = {
  app: 'yaad';
  version: 1;
  exportedAt: string;
  reminders: Reminder[];
  notes: Note[];
  tags: Tag[];
};

export async function buildExport(): Promise<ExportBundle> {
  const db = await getDb();
  const reminders = await db.getAllAsync<{ data: string }>('SELECT data FROM reminders');
  const notes = await db.getAllAsync<{ data: string }>('SELECT data FROM notes');
  const tags = await db.getAllAsync<{ data: string }>('SELECT data FROM tags');
  return {
    app: 'yaad',
    version: 1,
    exportedAt: nowIso(),
    reminders: reminders.map((row) => JSON.parse(row.data) as Reminder),
    notes: notes.map((row) => JSON.parse(row.data) as Note),
    tags: tags.map((row) => JSON.parse(row.data) as Tag),
  };
}

/** Human-readable export, for people who just want their list in a text file. */
export function bundleToText(bundle: ExportBundle): string {
  const lines: string[] = [`Yaad export — ${bundle.exportedAt}`, ''];

  lines.push('## Reminders', '');
  for (const reminder of bundle.reminders.filter((item) => !item.deletedAt)) {
    const when = reminder.dueAt ? new Date(reminder.dueAt).toLocaleString() : 'Someday';
    const mark = reminder.status === 'completed' ? 'x' : ' ';
    lines.push(`- [${mark}] ${reminder.title} — ${when}`);
    if (reminder.context.note) lines.push(`      ${reminder.context.note}`);
  }

  lines.push('', '## Notes', '');
  for (const note of bundle.notes.filter((item) => !item.deletedAt)) {
    lines.push(`### ${note.title || 'Untitled'}`);
    if (note.body) lines.push(note.body);
    for (const item of note.checklist) lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`);
    lines.push('');
  }

  return lines.join('\n');
}
