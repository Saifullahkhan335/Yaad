import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Reminder, Settings } from '@/core/models/types';
import { readKv, writeKv } from '@/core/repo/settings';
import { translate, type UiLanguage } from '@/i18n';
import { addMinutes, parseIso, withMinutesFromMidnight, addDays } from '@/core/util/time';

export const REMINDER_CATEGORY = 'yaad.reminder';
export const ANDROID_CHANNEL = 'yaad.reminders';

export const ACTION_DONE = 'yaad.done';
export const ACTION_SNOOZE = 'yaad.snooze';
export const ACTION_OPEN = 'yaad.open';
export const ACTION_NOTE = 'yaad.note';

/** Data we attach to every scheduled notification. */
export type ReminderNotificationData = {
  reminderId: string;
  kind: 'due' | 'followUp';
  followUpIndex?: number;
};

/**
 * Notifications are a best-effort side effect, never a precondition.
 *
 * On web most of this module is unavailable, and on any platform a scheduling
 * failure must not stop a reminder from being saved. Losing a buzz is
 * recoverable; losing the reminder is not.
 */
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

export function configureNotificationHandler() {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/**
 * Action buttons, in both languages. The category is re-registered whenever the
 * UI language changes so the buttons match the rest of the app.
 */
export async function registerCategories(language: UiLanguage) {
  if (!supported) return;
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key);

  await Notifications.setNotificationCategoryAsync(
    REMINDER_CATEGORY,
    [
      {
        identifier: ACTION_DONE,
        buttonTitle: t('notifications.actionDone'),
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_SNOOZE,
        buttonTitle: t('notifications.actionSnooze'),
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_NOTE,
        buttonTitle: t('notifications.actionNote'),
        options: { opensAppToForeground: false },
        textInput: {
          placeholder: t('notifications.notePlaceholder'),
          submitButtonTitle: t('notifications.noteSubmit'),
        },
      },
      {
        identifier: ACTION_OPEN,
        buttonTitle: t('notifications.actionOpen'),
        options: { opensAppToForeground: true },
      },
    ],
    { previewPlaceholder: t('common.appName') },
  );

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
      name: t('common.appName'),
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#0F766E',
    });
  }
}

export async function getPermissionStatus(): Promise<Notifications.PermissionStatus> {
  if (!supported) return 'undetermined' as Notifications.PermissionStatus;
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestPermission(): Promise<boolean> {
  if (!supported) return false;
  const { status } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return status === 'granted';
}

/* ------------------------------------------------------------ quiet hours */

/** True when `minutes` falls inside the quiet window, which may wrap midnight. */
export function isInQuietHours(minutes: number, quiet: Settings['quietHours']): boolean {
  if (!quiet.enabled) return false;
  if (quiet.start === quiet.end) return false;
  return quiet.start < quiet.end
    ? minutes >= quiet.start && minutes < quiet.end
    : minutes >= quiet.start || minutes < quiet.end;
}

/**
 * Pushes a delivery time out of the quiet window to the moment it ends. The
 * reminder itself keeps its real due time — only the buzz is held back.
 */
export function applyQuietHours(date: Date, quiet: Settings['quietHours']): Date {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (!isInQuietHours(minutes, quiet)) return date;
  const wrapsMidnight = quiet.start > quiet.end;
  const endsNextDay = wrapsMidnight && minutes >= quiet.start;
  const target = withMinutesFromMidnight(date, quiet.end);
  return endsNextDay ? addDays(target, 1) : target;
}

/* -------------------------------------------------------------- scheduling */

const notificationIdsKey = (reminderId: string) => `notif:${reminderId}`;

async function rememberIds(reminderId: string, ids: string[]) {
  await writeKv(notificationIdsKey(reminderId), ids);
}

export async function cancelForReminder(reminderId: string): Promise<void> {
  if (!supported) return;
  const ids = await readKv<string[]>(notificationIdsKey(reminderId), []);
  await Promise.all(
    ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)),
  );
  await rememberIds(reminderId, []);
}

function bodyFor(reminder: Reminder, language: UiLanguage): string | undefined {
  const bits = [
    reminder.context.note,
    reminder.context.person?.name,
    reminder.context.place?.name,
  ].filter(Boolean);
  if (bits.length > 0) return bits.join(' · ');
  return reminder.body || translate(language, 'common.appName');
}

/**
 * Schedules the due notification plus any follow-up nudges.
 *
 * Recurring reminders are scheduled one instance at a time: the next instance
 * is scheduled when the current one is completed or rolled. Custom intervals
 * ("every 3 weeks") have no native trigger, and a single source of truth beats
 * two different recurrence implementations drifting apart.
 */
export async function scheduleForReminder(
  reminder: Reminder,
  settings: Settings,
): Promise<string[]> {
  if (!supported) return [];
  await cancelForReminder(reminder.id);

  if (reminder.status === 'completed' || reminder.status === 'archived' || reminder.deletedAt) {
    return [];
  }

  const target = reminder.status === 'snoozed' ? reminder.snoozeUntil : reminder.dueAt;
  const due = parseIso(target);
  if (!due) return [];

  const language = settings.uiLanguage;
  const ids: string[] = [];
  const now = Date.now();

  const fireAt = applyQuietHours(due, settings.quietHours);
  if (fireAt.getTime() > now) {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: reminder.title,
        body: bodyFor(reminder, language),
        categoryIdentifier: REMINDER_CATEGORY,
        sound: 'default',
        data: { reminderId: reminder.id, kind: 'due' } satisfies ReminderNotificationData,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt },
    });
    ids.push(id);
  }

  const followUp = reminder.followUp;
  if (followUp && followUp.maxCount > 0) {
    for (let index = 1; index <= followUp.maxCount; index += 1) {
      const raw = addMinutes(due, followUp.intervalMinutes * index);
      const at = applyQuietHours(raw, settings.quietHours);
      if (at.getTime() <= now) continue;
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body: bodyFor(reminder, language),
          categoryIdentifier: REMINDER_CATEGORY,
          sound: 'default',
          data: {
            reminderId: reminder.id,
            kind: 'followUp',
            followUpIndex: index,
          } satisfies ReminderNotificationData,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL } : {}),
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
      ids.push(id);
    }
  }

  await rememberIds(reminder.id, ids);
  return ids;
}

/** Re-schedules everything — used after a settings change or on cold start. */
export async function rescheduleAll(reminders: Reminder[], settings: Settings): Promise<void> {
  const open = reminders.filter(
    (reminder) =>
      !reminder.deletedAt && (reminder.status === 'open' || reminder.status === 'snoozed'),
  );
  for (const reminder of open) {
    await scheduleForReminder(reminder, settings);
  }
}

/**
 * One summary instead of a wall of identical banners. Called when the app
 * notices several reminders came due while it was closed.
 */
export async function presentPileUpSummary(count: number, language: UiLanguage): Promise<void> {
  if (!supported || count < 3) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: translate(language, 'notifications.groupTitle', { count }),
      body: translate(language, 'notifications.groupBody'),
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL } : {}),
    },
    trigger: null,
  });
}

export async function clearBadge(): Promise<void> {
  await Notifications.setBadgeCountAsync(0).catch(() => undefined);
}
