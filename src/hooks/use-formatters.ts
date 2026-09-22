import { useCallback, useMemo } from 'react';

import type { Reminder } from '@/core/models/types';
import { effectiveDue } from '@/core/store/selectors';
import { dayDiff, parseIso } from '@/core/util/time';
import { useI18n } from '@/i18n';

/**
 * Date and time strings, formatted in the UI language and the user's digit
 * preference. Kept in one place so a reminder reads the same everywhere.
 */
export function useFormatters() {
  const { language, t, n } = useI18n();
  const locale = language === 'ur' ? 'ur-PK' : 'en-GB';

  const time = useCallback(
    (date: Date) =>
      n(
        date.toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }),
      ),
    [n],
  );

  const dayLabel = useCallback(
    (date: Date, now = new Date()) => {
      const diff = dayDiff(date, now);
      if (diff === 0) return t('common.today');
      if (diff === 1) return t('common.tomorrow');
      if (diff === -1) return t('common.yesterday');
      return n(
        date.toLocaleDateString(locale, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
        }),
      );
    },
    [t, n, locale],
  );

  const monthLabel = useCallback(
    (date: Date) => n(date.toLocaleDateString(locale, { month: 'long', year: 'numeric' })),
    [n, locale],
  );

  /** The compact string that goes in a reminder row's time chip. */
  const dueChip = useCallback(
    (reminder: Reminder, now = new Date()) => {
      const due = effectiveDue(reminder);
      if (!due) return t('time.someday');
      if (reminder.isAllDay) return dayLabel(due, now);

      const diff = dayDiff(due, now);
      if (diff === 0) return time(due);
      return `${dayLabel(due, now)} · ${time(due)}`;
    },
    [t, dayLabel, time],
  );

  /** How late something is, for the overdue rail. */
  const overdueBy = useCallback(
    (reminder: Reminder, now = new Date()) => {
      const due = effectiveDue(reminder);
      if (!due) return undefined;
      const minutes = Math.floor((now.getTime() - due.getTime()) / 60_000);
      if (minutes < 1) return undefined;
      if (minutes < 60)
        return t('time.overdueBy', { duration: t('time.inMinutes', { count: n(minutes) }) });
      const hours = Math.floor(minutes / 60);
      if (hours < 24)
        return t('time.overdueBy', { duration: t('time.inHours', { count: n(hours) }) });
      const days = Math.floor(hours / 24);
      return t('time.overdueBy', { duration: t('time.daysAgo', { count: n(days) }) });
    },
    [t, n],
  );

  const relativeFromIso = useCallback(
    (iso?: string, now = new Date()) => {
      const date = parseIso(iso);
      if (!date) return '';
      const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
      if (Math.abs(minutes) < 1) return t('common.now');
      if (minutes > 0 && minutes < 60) return t('time.minutesAgo', { count: n(minutes) });
      if (minutes > 0 && minutes < 60 * 24)
        return t('time.hoursAgo', { count: n(Math.floor(minutes / 60)) });
      if (minutes < 0 && minutes > -60) return t('time.inMinutes', { count: n(-minutes) });
      return `${dayLabel(date, now)} · ${time(date)}`;
    },
    [t, n, dayLabel, time],
  );

  return useMemo(
    () => ({ time, dayLabel, monthLabel, dueChip, overdueBy, relativeFromIso }),
    [time, dayLabel, monthLabel, dueChip, overdueBy, relativeFromIso],
  );
}
