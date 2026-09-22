import type { Note, Reminder, Tag } from '@/core/models/types';
import { matchesQuery } from '@/core/search/transliterate';
import { dayKey, endOfDay, parseIso, startOfDay } from '@/core/util/time';

export type TodaySection = 'overdue' | 'nowSoon' | 'laterToday' | 'anytime';

export type TodayGroups = {
  overdue: Reminder[];
  nowSoon: Reminder[];
  laterToday: Reminder[];
  anytime: Reminder[];
  pinnedNotes: Note[];
  /** True when there is genuinely nothing scheduled, as opposed to nothing at all. */
  isAllClear: boolean;
};

/** Anything due within this window counts as "now & soon". */
const SOON_MINUTES = 90;

function effectiveDue(reminder: Reminder): Date | undefined {
  if (reminder.status === 'snoozed' && reminder.snoozeUntil) return parseIso(reminder.snoozeUntil);
  return parseIso(reminder.dueAt);
}

export function isActive(reminder: Reminder): boolean {
  return !reminder.deletedAt && (reminder.status === 'open' || reminder.status === 'snoozed');
}

export function groupForToday(reminders: Reminder[], notes: Note[], now: Date): TodayGroups {
  const dayEnd = endOfDay(now).getTime();
  const soonEdge = now.getTime() + SOON_MINUTES * 60_000;

  const overdue: Reminder[] = [];
  const nowSoon: Reminder[] = [];
  const laterToday: Reminder[] = [];
  const anytime: Reminder[] = [];

  for (const reminder of reminders) {
    if (!isActive(reminder)) continue;
    const due = effectiveDue(reminder);

    if (!due) {
      // "Someday" items stay out of Today; only all-day items for today show.
      continue;
    }
    const time = due.getTime();
    if (time < now.getTime()) {
      overdue.push(reminder);
    } else if (time > dayEnd) {
      continue;
    } else if (reminder.isAllDay) {
      anytime.push(reminder);
    } else if (time <= soonEdge) {
      nowSoon.push(reminder);
    } else {
      laterToday.push(reminder);
    }
  }

  const bySoonest = (a: Reminder, b: Reminder) =>
    (effectiveDue(a)?.getTime() ?? 0) - (effectiveDue(b)?.getTime() ?? 0);
  overdue.sort(bySoonest);
  nowSoon.sort(bySoonest);
  laterToday.sort(bySoonest);

  const pinnedNotes = notes.filter((note) => note.pinned && !note.deletedAt);
  const scheduled = overdue.length + nowSoon.length + laterToday.length + anytime.length;

  return {
    overdue,
    nowSoon,
    laterToday,
    anytime,
    pinnedNotes,
    isAllClear: scheduled === 0,
  };
}

/* ------------------------------------------------------------- list filters */

export type ReminderFilter = 'all' | 'scheduled' | 'recurring' | 'someday' | 'completed';
export type ReminderSort = 'soonest' | 'latest' | 'created';

export function filterReminders(
  reminders: Reminder[],
  filter: ReminderFilter,
  sort: ReminderSort = 'soonest',
): Reminder[] {
  const live = reminders.filter((reminder) => !reminder.deletedAt);

  let subset: Reminder[];
  switch (filter) {
    case 'scheduled':
      subset = live.filter((reminder) => isActive(reminder) && Boolean(reminder.dueAt));
      break;
    case 'recurring':
      subset = live.filter((reminder) => isActive(reminder) && Boolean(reminder.repeatRule));
      break;
    case 'someday':
      subset = live.filter((reminder) => isActive(reminder) && !reminder.dueAt);
      break;
    case 'completed':
      subset = live.filter((reminder) => reminder.status === 'completed');
      break;
    case 'all':
    default:
      subset = live.filter(isActive);
      break;
  }

  const sorted = [...subset];
  if (sort === 'created') {
    sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    sorted.sort((a, b) => {
      const at = effectiveDue(a)?.getTime();
      const bt = effectiveDue(b)?.getTime();
      // Undated items always sink to the bottom, whichever way we are sorting.
      if (at === undefined && bt === undefined) return 0;
      if (at === undefined) return 1;
      if (bt === undefined) return -1;
      return sort === 'latest' ? bt - at : at - bt;
    });
  }
  return sorted;
}

/** Date headers for the reminders list, keyed by local day. */
export function groupByDay(reminders: Reminder[]): { key: string; items: Reminder[] }[] {
  const buckets = new Map<string, Reminder[]>();
  for (const reminder of reminders) {
    const due = effectiveDue(reminder);
    const key = due ? dayKey(due) : 'someday';
    const list = buckets.get(key);
    if (list) list.push(reminder);
    else buckets.set(key, [reminder]);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => {
      if (a === 'someday') return 1;
      if (b === 'someday') return -1;
      return a.localeCompare(b);
    })
    .map(([key, items]) => ({ key, items }));
}

/* ----------------------------------------------------------------- calendar */

export type CalendarBuckets = Map<string, Reminder[]>;

export function bucketByDay(reminders: Reminder[]): CalendarBuckets {
  const buckets: CalendarBuckets = new Map();
  for (const reminder of reminders) {
    if (reminder.deletedAt) continue;
    const due = effectiveDue(reminder);
    if (!due) continue;
    const key = dayKey(due);
    const list = buckets.get(key);
    if (list) list.push(reminder);
    else buckets.set(key, [reminder]);
  }
  for (const list of buckets.values()) {
    list.sort((a, b) => (effectiveDue(a)?.getTime() ?? 0) - (effectiveDue(b)?.getTime() ?? 0));
  }
  return buckets;
}

export function remindersOnDay(reminders: Reminder[], day: Date): Reminder[] {
  const start = startOfDay(day).getTime();
  const end = endOfDay(day).getTime();
  return reminders
    .filter((reminder) => {
      if (reminder.deletedAt) return false;
      const due = effectiveDue(reminder);
      if (!due) return false;
      const time = due.getTime();
      return time >= start && time <= end;
    })
    .sort((a, b) => (effectiveDue(a)?.getTime() ?? 0) - (effectiveDue(b)?.getTime() ?? 0));
}

/* ------------------------------------------------------------------- search */

export type SearchScope = 'all' | 'reminders' | 'notes' | 'tags';

export type SearchResults = {
  reminders: Reminder[];
  notes: Note[];
  tags: Tag[];
};

/**
 * One query runs against both scripts: `matchesQuery` compares consonant
 * skeletons, so "bijli" finds بجلی and the other way round.
 */
export function search(
  query: string,
  scope: SearchScope,
  data: { reminders: Reminder[]; notes: Note[]; tags: Tag[] },
): SearchResults {
  const trimmed = query.trim();
  if (!trimmed) return { reminders: [], notes: [], tags: [] };

  const wantReminders = scope === 'all' || scope === 'reminders';
  const wantNotes = scope === 'all' || scope === 'notes';
  const wantTags = scope === 'all' || scope === 'tags';

  const reminders = wantReminders
    ? data.reminders.filter((reminder) => {
        if (reminder.deletedAt) return false;
        const haystack = [
          reminder.title,
          reminder.body ?? '',
          reminder.context.note ?? '',
          reminder.context.person?.name ?? '',
          reminder.context.place?.name ?? '',
          reminder.transcript ?? '',
        ].join(' ');
        return matchesQuery(haystack, trimmed);
      })
    : [];

  const notes = wantNotes
    ? data.notes.filter((note) => {
        if (note.deletedAt) return false;
        const haystack = [note.title, note.body, ...note.checklist.map((item) => item.text)].join(
          ' ',
        );
        return matchesQuery(haystack, trimmed);
      })
    : [];

  const tags = wantTags ? data.tags.filter((tag) => matchesQuery(tag.name, trimmed)) : [];

  return { reminders, notes, tags };
}

export { effectiveDue };
