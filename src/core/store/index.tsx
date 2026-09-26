import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { AppState } from 'react-native';

import { DEFAULT_SETTINGS, createReminder } from '@/core/models/defaults';
import type {
  ActivityKind,
  Id,
  Note,
  PendingCapture,
  Reminder,
  Settings,
  SyncState,
  Tag,
} from '@/core/models/types';
import {
  cancelForReminder,
  registerCategories,
  rescheduleAll,
  scheduleForReminder,
} from '@/core/notifications';
import { advanceRule, nextOccurrence } from '@/core/parse/recurrence';
import * as notesRepo from '@/core/repo/notes';
import * as remindersRepo from '@/core/repo/reminders';
import * as settingsRepo from '@/core/repo/settings';
import * as tagsRepo from '@/core/repo/tags';
import { readSyncState, runSync } from '@/core/sync';
import { newId } from '@/core/util/id';
import { addDays, nowIso, parseIso } from '@/core/util/time';

export type Toast = {
  id: string;
  message: string;
  /** Yaad prefers an undo over an "are you sure?"; this is how that is offered. */
  undoLabel?: string;
  onUndo?: () => void;
};

type State = {
  ready: boolean;
  reminders: Reminder[];
  notes: Note[];
  tags: Tag[];
  settings: Settings;
  sync: SyncState;
  pendingCaptures: PendingCapture[];
  toast?: Toast;
};

const initialState: State = {
  ready: false,
  reminders: [],
  notes: [],
  tags: [],
  settings: DEFAULT_SETTINGS,
  sync: { status: 'idle', pending: 0 },
  pendingCaptures: [],
};

type Action =
  | { type: 'hydrated'; payload: Omit<State, 'ready' | 'toast'> }
  | { type: 'reminders'; payload: Reminder[] }
  | { type: 'notes'; payload: Note[] }
  | { type: 'tags'; payload: Tag[] }
  | { type: 'settings'; payload: Settings }
  | { type: 'sync'; payload: SyncState }
  | { type: 'pendingCaptures'; payload: PendingCapture[] }
  | { type: 'toast'; payload: Toast | undefined };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrated':
      return { ...state, ...action.payload, ready: true };
    case 'reminders':
      return { ...state, reminders: action.payload };
    case 'notes':
      return { ...state, notes: action.payload };
    case 'tags':
      return { ...state, tags: action.payload };
    case 'settings':
      return { ...state, settings: action.payload };
    case 'sync':
      return { ...state, sync: action.payload };
    case 'pendingCaptures':
      return { ...state, pendingCaptures: action.payload };
    case 'toast':
      return { ...state, toast: action.payload };
  }
}

function withActivity(reminder: Reminder, kind: ActivityKind, detail?: string): Reminder {
  return {
    ...reminder,
    activity: [...reminder.activity, { id: newId('a'), kind, at: nowIso(), detail }],
  };
}

export type StoreActions = {
  saveReminder: (reminder: Reminder) => Promise<Reminder>;
  deleteReminder: (id: Id, options?: { silent?: boolean }) => Promise<void>;
  completeReminder: (id: Id) => Promise<void>;
  reopenReminder: (id: Id) => Promise<void>;
  snoozeReminder: (id: Id, until: Date) => Promise<void>;
  saveNote: (note: Note) => Promise<Note>;
  deleteNote: (id: Id) => Promise<void>;
  toggleNotePin: (id: Id) => Promise<void>;
  linkNoteToReminder: (noteId: Id, reminderId: Id) => Promise<void>;
  saveTag: (tag: Tag) => Promise<Tag>;
  deleteTag: (id: Id) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  addPendingCapture: (capture: PendingCapture) => Promise<void>;
  resolvePendingCapture: (id: Id) => Promise<void>;
  syncNow: () => Promise<void>;
  showToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: () => void;
  reload: () => Promise<void>;
};

const StoreContext = createContext<{ state: State; actions: StoreActions } | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Action callbacks are created once and need the latest state without being
  // rebuilt on every change, so the mirror is updated after commit, not during
  // render.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refreshReminders = useCallback(async () => {
    dispatch({ type: 'reminders', payload: await remindersRepo.listReminders() });
  }, []);
  const refreshNotes = useCallback(async () => {
    dispatch({ type: 'notes', payload: await notesRepo.listNotes() });
  }, []);

  const reload = useCallback(async () => {
    const [reminders, notes, tags, settings, sync, pendingCaptures] = await Promise.all([
      remindersRepo.listReminders(),
      notesRepo.listNotes(),
      tagsRepo.listTags(),
      settingsRepo.loadSettings(),
      readSyncState(),
      settingsRepo.listPendingCaptures(),
    ]);
    dispatch({
      type: 'hydrated',
      payload: { reminders, notes, tags, settings, sync, pendingCaptures },
    });
    return { reminders, settings };
  }, []);

  /* Reminders that slipped are moved forward on the next foreground, never
     silently — `rolledFrom` is what the row badge reads. */
  const rollOverdueReminders = useCallback(async (reminders: Reminder[], settings: Settings) => {
    const now = Date.now();
    for (const reminder of reminders) {
      if (reminder.status !== 'open' || !reminder.dueAt) continue;
      if (!reminder.followUp?.autoRollToTomorrow) continue;
      const due = parseIso(reminder.dueAt);
      if (!due || due.getTime() >= now) continue;
      // Give the follow-ups a chance to land before moving anything.
      const grace = (reminder.followUp.intervalMinutes * reminder.followUp.maxCount + 30) * 60_000;
      if (now - due.getTime() < grace) continue;

      const rolled = withActivity(
        {
          ...reminder,
          dueAt: addDays(due, 1).toISOString(),
          rolledFrom: reminder.dueAt,
          followUpCount: 0,
        },
        'rolled',
      );
      const saved = await remindersRepo.saveReminder(rolled);
      await scheduleForReminder(saved, settings);
    }
  }, []);

  /* Boot: hydrate, register notification categories, catch up on anything that
     slipped while the app was closed. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { reminders, settings } = await reload();
      if (cancelled) return;
      try {
        await registerCategories(settings.uiLanguage);
        await rollOverdueReminders(reminders, settings);
        await rescheduleAll(await remindersRepo.listReminders(), settings);
      } catch {
        // The app is usable by this point; catching up on schedules is the
        // part that is allowed to fail.
      }
      if (!cancelled) await refreshReminders();
    })();
    return () => {
      cancelled = true;
    };
  }, [reload, refreshReminders, rollOverdueReminders]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      (async () => {
        const settings = stateRef.current.settings;
        await rollOverdueReminders(stateRef.current.reminders, settings);
        await refreshReminders();
        dispatch({ type: 'sync', payload: await readSyncState() });
      })();
    });
    return () => subscription.remove();
  }, [refreshReminders, rollOverdueReminders]);

  const showToast = useCallback((toast: Omit<Toast, 'id'>) => {
    clearTimeout(toastTimer.current);
    const next = { ...toast, id: newId('toast') };
    dispatch({ type: 'toast', payload: next });
    toastTimer.current = setTimeout(() => dispatch({ type: 'toast', payload: undefined }), 5000);
  }, []);

  const dismissToast = useCallback(() => {
    clearTimeout(toastTimer.current);
    dispatch({ type: 'toast', payload: undefined });
  }, []);

  const actions = useMemo<StoreActions>(() => {
    const saveReminder = async (reminder: Reminder) => {
      const saved = await remindersRepo.saveReminder(reminder);
      await scheduleForReminder(saved, stateRef.current.settings);
      await refreshReminders();
      return saved;
    };

    const deleteReminder = async (id: Id, options?: { silent?: boolean }) => {
      const existing = stateRef.current.reminders.find((item) => item.id === id);
      await remindersRepo.deleteReminder(id);
      await cancelForReminder(id);
      await refreshReminders();
      if (existing && !options?.silent) {
        showToast({
          message: 'deleted',
          undoLabel: 'undo',
          onUndo: async () => {
            const restored = await remindersRepo.restoreReminder({
              ...existing,
              status: existing.status,
            });
            await scheduleForReminder(restored, stateRef.current.settings);
            await refreshReminders();
          },
        });
      }
    };

    /**
     * Completing a recurring reminder closes this instance and opens the next
     * one, so the series survives and the completed occurrence stays in history.
     */
    const completeReminder = async (id: Id) => {
      const existing = stateRef.current.reminders.find((item) => item.id === id);
      if (!existing) return;
      const at = nowIso();

      const completed = withActivity(
        { ...existing, status: 'completed', completedAt: at, snoozeUntil: undefined },
        'completed',
      );

      if (existing.repeatRule && existing.dueAt) {
        const from = parseIso(existing.dueAt);
        const next = from ? nextOccurrence(existing.repeatRule, from) : undefined;
        if (next) {
          const advanced = advanceRule(existing.repeatRule);
          const successor = createReminder({
            ...existing,
            id: newId('r'),
            status: 'open',
            completedAt: undefined,
            snoozeUntil: undefined,
            rolledFrom: undefined,
            followUpCount: 0,
            dueAt: next.toISOString(),
            repeatRule: advanced,
            activity: [{ id: newId('a'), kind: 'created', at }],
            createdAt: at,
            updatedAt: at,
          });
          // The finished occurrence keeps no rule of its own.
          const closed = await remindersRepo.saveReminder({ ...completed, repeatRule: undefined });
          await cancelForReminder(closed.id);
          const saved = await remindersRepo.saveReminder(successor);
          await scheduleForReminder(saved, stateRef.current.settings);
          await refreshReminders();
          return;
        }
      }

      const saved = await remindersRepo.saveReminder(completed);
      await cancelForReminder(saved.id);
      await refreshReminders();
    };

    const reopenReminder = async (id: Id) => {
      const existing = stateRef.current.reminders.find((item) => item.id === id);
      if (!existing) return;
      const reopened = withActivity(
        { ...existing, status: 'open', completedAt: undefined },
        'reopened',
      );
      await saveReminder(reopened);
    };

    const snoozeReminder = async (id: Id, until: Date) => {
      const existing = stateRef.current.reminders.find((item) => item.id === id);
      if (!existing) return;
      const snoozed = withActivity(
        { ...existing, status: 'snoozed', snoozeUntil: until.toISOString() },
        'snoozed',
        until.toISOString(),
      );
      await saveReminder(snoozed);
    };

    const saveNote = async (note: Note) => {
      const saved = await notesRepo.saveNote(note);
      await refreshNotes();
      return saved;
    };

    const deleteNote = async (id: Id) => {
      const existing = stateRef.current.notes.find((item) => item.id === id);
      await notesRepo.deleteNote(id);
      await refreshNotes();
      if (existing) {
        showToast({
          message: 'noteDeleted',
          undoLabel: 'undo',
          onUndo: async () => {
            await notesRepo.restoreNote(existing);
            await refreshNotes();
          },
        });
      }
    };

    const toggleNotePin = async (id: Id) => {
      const existing = stateRef.current.notes.find((item) => item.id === id);
      if (!existing) return;
      await saveNote({ ...existing, pinned: !existing.pinned });
    };

    const linkNoteToReminder = async (noteId: Id, reminderId: Id) => {
      const note = stateRef.current.notes.find((item) => item.id === noteId);
      const reminder = stateRef.current.reminders.find((item) => item.id === reminderId);
      if (!note || !reminder) return;
      await notesRepo.saveNote({
        ...note,
        linkedReminderIds: Array.from(new Set([...note.linkedReminderIds, reminderId])),
      });
      await remindersRepo.saveReminder({ ...reminder, linkedNoteId: noteId });
      await Promise.all([refreshNotes(), refreshReminders()]);
    };

    const saveTag = async (tag: Tag) => {
      const saved = await tagsRepo.saveTag(tag);
      dispatch({ type: 'tags', payload: await tagsRepo.listTags() });
      return saved;
    };

    const deleteTag = async (id: Id) => {
      await tagsRepo.deleteTag(id);
      dispatch({ type: 'tags', payload: await tagsRepo.listTags() });
    };

    const updateSettings = async (patch: Partial<Settings>) => {
      const next = { ...stateRef.current.settings, ...patch };
      await settingsRepo.saveSettings(next);
      dispatch({ type: 'settings', payload: next });
      if (patch.uiLanguage && patch.uiLanguage !== stateRef.current.settings.uiLanguage) {
        await registerCategories(next.uiLanguage);
      }
      if (patch.quietHours || patch.defaultFollowUp) {
        await rescheduleAll(stateRef.current.reminders, next);
      }
    };

    const addPendingCapture = async (capture: PendingCapture) => {
      await settingsRepo.savePendingCapture(capture);
      dispatch({ type: 'pendingCaptures', payload: await settingsRepo.listPendingCaptures() });
    };

    const resolvePendingCapture = async (id: Id) => {
      await settingsRepo.removePendingCapture(id);
      dispatch({ type: 'pendingCaptures', payload: await settingsRepo.listPendingCaptures() });
    };

    const syncNow = async () => {
      dispatch({ type: 'sync', payload: { ...stateRef.current.sync, status: 'syncing' } });
      const result = await runSync();
      dispatch({ type: 'sync', payload: result.state });
      if (result.pulled.reminders.length > 0 || result.pulled.notes.length > 0) {
        for (const reminder of result.pulled.reminders) await remindersRepo.saveReminder(reminder);
        for (const note of result.pulled.notes) await notesRepo.saveNote(note);
        await Promise.all([refreshReminders(), refreshNotes()]);
      }
    };

    return {
      saveReminder,
      deleteReminder,
      completeReminder,
      reopenReminder,
      snoozeReminder,
      saveNote,
      deleteNote,
      toggleNotePin,
      linkNoteToReminder,
      saveTag,
      deleteTag,
      updateSettings,
      addPendingCapture,
      resolvePendingCapture,
      syncNow,
      showToast,
      dismissToast,
      reload: async () => {
        await reload();
      },
    };
  }, [refreshReminders, refreshNotes, reload, showToast, dismissToast]);

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used inside StoreProvider');
  return context;
}

export function useSettings(): Settings {
  return useStore().state.settings;
}

export function useReminders(): Reminder[] {
  return useStore().state.reminders;
}

export function useNotes(): Note[] {
  return useStore().state.notes;
}

export function useActions(): StoreActions {
  return useStore().actions;
}
