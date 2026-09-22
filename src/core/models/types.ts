/** Core domain types for Yaad. These mirror the persisted shape one-for-one. */

export type Id = string;
/** ISO-8601 with timezone, e.g. 2026-09-22T17:00:00.000+05:00 */
export type IsoDateTime = string;

export type Priority = 'low' | 'medium' | 'high';
export type ReminderStatus = 'open' | 'completed' | 'snoozed' | 'archived';
export type LanguageTag = 'en' | 'ur' | 'roman' | 'mixed';
export type CreatedVia = 'voice' | 'text';

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** 0 = Sunday … 6 = Saturday, matching `Date.prototype.getDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type EndCondition =
  { type: 'never' } | { type: 'onDate'; date: IsoDateTime } | { type: 'afterCount'; count: number };

export type RepeatRule = {
  frequency: Frequency;
  /** Every `interval` units of `frequency`. Always >= 1. */
  interval: number;
  /** Only for `weekly`. Empty means "same weekday as the due date". */
  weekdays?: Weekday[];
  /** Only for `monthly`. Falls back to the due date's day when absent. */
  dayOfMonth?: number;
  endCondition?: EndCondition;
  /** How many instances have already fired, for `afterCount`. */
  completedCount?: number;
};

export type FollowUpRule = {
  /** Wait this long after a missed due time before nudging again. */
  intervalMinutes: number;
  /** Stop after this many extra nudges. */
  maxCount: number;
  /** Move an untouched reminder to tomorrow rather than leaving it overdue. */
  autoRollToTomorrow: boolean;
};

export type Place = {
  name: string;
  lat?: number;
  lng?: number;
  /** V2 — stored now so a location trigger can be switched on without migrating. */
  trigger?: 'arrive' | 'leave';
};

export type PersonRef = {
  name: string;
  /** Contact identifier when the user picked from the address book. */
  contactId?: string;
};

export type MediaRef = {
  id: Id;
  kind: 'image' | 'audio';
  /** File URI inside the app's document directory. */
  uri: string;
  durationMs?: number;
  createdAt: IsoDateTime;
};

export type ReminderContext = {
  note?: string;
  place?: Place;
  person?: PersonRef;
  photoRefs: MediaRef[];
  voiceClipRef?: MediaRef;
};

/** Per-field certainty from the parser. 1 = stated outright, 0 = not found. */
export type FieldConfidence = {
  title?: number;
  dueAt?: number;
  time?: number;
  repeatRule?: number;
  person?: number;
  place?: number;
  priority?: number;
  type?: number;
};

export type ActivityKind =
  'created' | 'completed' | 'reopened' | 'snoozed' | 'rescheduled' | 'rolled' | 'edited';

export type ActivityEntry = {
  id: Id;
  kind: ActivityKind;
  at: IsoDateTime;
  /** Rendered into the history line, e.g. the new due time. */
  detail?: string;
};

export type Reminder = {
  id: Id;
  title: string;
  body?: string;
  /** Absent means "someday" — deliberately unscheduled, never a guessed time. */
  dueAt?: IsoDateTime;
  /** True when the user said a day but no time; the row shows "Anytime". */
  isAllDay?: boolean;
  repeatRule?: RepeatRule;
  followUp?: FollowUpRule;
  /** How many follow-up nudges have already fired for the current instance. */
  followUpCount?: number;
  priority: Priority;
  status: ReminderStatus;
  snoozeUntil?: IsoDateTime;
  completedAt?: IsoDateTime;
  /** Set when auto-roll moved this, so the row can say it slipped. */
  rolledFrom?: IsoDateTime;
  context: ReminderContext;
  tags: Id[];
  listId?: Id;
  linkedNoteId?: Id;
  language: LanguageTag;
  createdVia: CreatedVia;
  transcript?: string;
  confidence?: FieldConfidence;
  activity: ActivityEntry[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  deletedAt?: IsoDateTime;
};

export type ChecklistItem = {
  id: Id;
  text: string;
  done: boolean;
};

export type Note = {
  id: Id;
  title: string;
  /** Plain text with newlines. Checklists live in their own field. */
  body: string;
  checklist: ChecklistItem[];
  media: MediaRef[];
  tags: Id[];
  pinned: boolean;
  linkedReminderIds: Id[];
  language: LanguageTag;
  createdVia: CreatedVia;
  transcript?: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  deletedAt?: IsoDateTime;
};

export type TagKind = 'tag' | 'list';

export type Tag = {
  id: Id;
  name: string;
  color: string;
  type: TagKind;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  deletedAt?: IsoDateTime;
};

export type QuietHours = {
  enabled: boolean;
  /** Minutes from midnight, local time. Wraps past midnight when start > end. */
  start: number;
  end: number;
};

export type SnoozeOption = {
  id: string;
  minutes: number;
};

/** Minutes-from-midnight defaults for the words the parser resolves. */
export type RelativeTimeDefaults = {
  morning: number;
  afternoon: number;
  evening: number;
  night: number;
  subah: number;
};

export type SpeechProcessing = 'onDevice' | 'cloud';

export type Settings = {
  uiLanguage: 'en' | 'ur';
  /** Follow the device locale instead of a fixed UI language. */
  uiLanguageAuto: boolean;
  inputLanguages: LanguageTag[];
  urduReadback: boolean;
  transliteration: 'roman' | 'script';
  easternDigits: boolean;
  quietHours: QuietHours;
  defaultSnoozeOptions: SnoozeOption[];
  relativeTimes: RelativeTimeDefaults;
  defaultFollowUp: FollowUpRule;
  theme: 'system' | 'light' | 'dark';
  syncEnabled: boolean;
  speechProcessing: SpeechProcessing;
  deleteAudioAfterTranscribe: boolean;
  onboardingComplete: boolean;
};

/** A capture that could not be transcribed yet — never dropped. */
export type PendingCapture = {
  id: Id;
  audioUri?: string;
  transcript?: string;
  intent: 'reminder' | 'note';
  reason: 'stt-unavailable' | 'stt-failed' | 'offline';
  createdAt: IsoDateTime;
};

export type EntityKind = 'reminder' | 'note' | 'tag';

/** One pending change for the sync outbox. */
export type OutboxEntry = {
  id: Id;
  entity: EntityKind;
  entityId: Id;
  op: 'upsert' | 'delete';
  /** Monotonic per-entity counter used to detect conflicting edits. */
  revision: number;
  payload: string;
  createdAt: IsoDateTime;
  attempts: number;
  lastError?: string;
};

export type SyncState = {
  status: 'idle' | 'syncing' | 'offline' | 'error';
  lastSyncedAt?: IsoDateTime;
  pending: number;
  lastError?: string;
};
