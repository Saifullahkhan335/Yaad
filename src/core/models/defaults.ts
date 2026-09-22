import { newId } from '@/core/util/id';
import { nowIso } from '@/core/util/time';

import type { FollowUpRule, Note, Reminder, ReminderContext, Settings, Tag } from './types';

export const DEFAULT_FOLLOW_UP: FollowUpRule = {
  intervalMinutes: 15,
  maxCount: 2,
  autoRollToTomorrow: false,
};

export const DEFAULT_SETTINGS: Settings = {
  uiLanguage: 'en',
  uiLanguageAuto: true,
  inputLanguages: ['en', 'ur', 'roman'],
  urduReadback: true,
  transliteration: 'script',
  easternDigits: false,
  quietHours: { enabled: true, start: 22 * 60, end: 7 * 60 },
  defaultSnoozeOptions: [
    { id: 'm10', minutes: 10 },
    { id: 'h1', minutes: 60 },
    { id: 'h3', minutes: 180 },
    { id: 'evening', minutes: -1 },
    { id: 'tomorrow', minutes: -2 },
  ],
  relativeTimes: {
    morning: 9 * 60,
    afternoon: 14 * 60,
    evening: 18 * 60,
    night: 21 * 60,
    subah: 8 * 60,
  },
  defaultFollowUp: DEFAULT_FOLLOW_UP,
  theme: 'system',
  syncEnabled: false,
  speechProcessing: 'onDevice',
  deleteAudioAfterTranscribe: true,
  onboardingComplete: false,
};

export function emptyContext(): ReminderContext {
  return { photoRefs: [] };
}

export function createReminder(partial: Partial<Reminder> = {}): Reminder {
  const at = nowIso();
  return {
    id: newId('r'),
    title: '',
    priority: 'medium',
    status: 'open',
    context: emptyContext(),
    tags: [],
    language: 'en',
    createdVia: 'text',
    activity: [{ id: newId('a'), kind: 'created', at }],
    createdAt: at,
    updatedAt: at,
    ...partial,
  };
}

export function createNote(partial: Partial<Note> = {}): Note {
  const at = nowIso();
  return {
    id: newId('n'),
    title: '',
    body: '',
    checklist: [],
    media: [],
    tags: [],
    pinned: false,
    linkedReminderIds: [],
    language: 'en',
    createdVia: 'text',
    createdAt: at,
    updatedAt: at,
    ...partial,
  };
}

/** Tag swatches drawn from the accent family so lists never look like confetti. */
export const TAG_COLORS = [
  '#0F766E',
  '#2F5FA8',
  '#9A6300',
  '#A93226',
  '#6B4FA0',
  '#2C7A4B',
] as const;

export function createTag(partial: Partial<Tag> = {}): Tag {
  const at = nowIso();
  return {
    id: newId('t'),
    name: '',
    color: TAG_COLORS[0],
    type: 'tag',
    createdAt: at,
    updatedAt: at,
    ...partial,
  };
}
