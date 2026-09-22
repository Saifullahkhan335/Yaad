import type { RepeatRule, Weekday } from '@/core/models/types';
import type { I18n } from '@/i18n';
import { addDays, addMonths, addYears, parseIso, startOfDay } from '@/core/util/time';

/**
 * Advances a repeat rule to the instance after `from`.
 *
 * Returns `undefined` once the rule's end condition is met, which is how a
 * finished recurring reminder stops rescheduling itself.
 */
export function nextOccurrence(rule: RepeatRule, from: Date): Date | undefined {
  const interval = Math.max(1, rule.interval);
  let next: Date;

  switch (rule.frequency) {
    case 'daily':
      next = addDays(from, interval);
      break;
    case 'weekly': {
      const days = rule.weekdays?.length ? [...rule.weekdays].sort((a, b) => a - b) : undefined;
      if (!days) {
        next = addDays(from, 7 * interval);
        break;
      }
      // Walk forward to the next selected weekday; roll into the following
      // period once this week's days are used up.
      const current = from.getDay() as Weekday;
      const upcoming = days.find((day) => day > current);
      if (upcoming !== undefined) {
        next = addDays(from, upcoming - current);
      } else {
        const weeksToSkip = interval;
        const firstDay = days[0];
        next = addDays(from, 7 * weeksToSkip - current + firstDay);
      }
      break;
    }
    case 'monthly': {
      next = addMonths(from, interval);
      if (rule.dayOfMonth) {
        const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
        next.setDate(Math.min(rule.dayOfMonth, lastDay));
      }
      break;
    }
    case 'yearly':
      next = addYears(from, interval);
      break;
  }

  const end = rule.endCondition;
  if (end?.type === 'onDate') {
    const limit = parseIso(end.date);
    if (limit && startOfDay(next).getTime() > startOfDay(limit).getTime()) return undefined;
  }
  if (end?.type === 'afterCount') {
    const done = (rule.completedCount ?? 0) + 1;
    if (done >= end.count) return undefined;
  }
  return next;
}

/** Bumps the instance counter so `afterCount` rules eventually finish. */
export function advanceRule(rule: RepeatRule): RepeatRule {
  if (rule.endCondition?.type !== 'afterCount') return rule;
  return { ...rule, completedCount: (rule.completedCount ?? 0) + 1 };
}

const WEEKDAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

/** Short weekday names in the UI language, for the repeat summary line. */
export function weekdayNames(language: 'en' | 'ur', short = true): string[] {
  if (language === 'ur') {
    return short
      ? ['اتوار', 'پیر', 'منگل', 'بدھ', 'جمعرات', 'جمعہ', 'ہفتہ']
      : ['اتوار', 'پیر', 'منگل', 'بدھ', 'جمعرات', 'جمعہ', 'ہفتہ'];
  }
  return short
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : WEEKDAY_KEYS.map((key) => key[0].toUpperCase() + key.slice(1));
}

const WEEKDAY_SET = [1, 2, 3, 4, 5].join(',');

/**
 * Plain-language summary: "every week on Thu", "ہر جمعرات کو".
 * Shown under the recurrence sheet so nobody has to decode the controls.
 */
export function describeRecurrence(rule: RepeatRule, i18n: I18n): string {
  const { t, n, language } = i18n;
  const names = weekdayNames(language);
  const interval = Math.max(1, rule.interval);

  let core: string;
  switch (rule.frequency) {
    case 'daily':
      core =
        interval === 1
          ? t('recurrenceSummary.daily')
          : t('recurrenceSummary.dailyN', { count: n(interval) });
      break;
    case 'weekly': {
      const days = rule.weekdays?.length ? [...rule.weekdays].sort((a, b) => a - b) : [];
      if (days.join(',') === WEEKDAY_SET && interval === 1) {
        core = t('recurrenceSummary.weekdays');
        break;
      }
      const label = days.length ? days.map((day) => names[day]).join('، ') : '';
      core =
        interval === 1
          ? t('recurrenceSummary.weekly', { days: label })
          : t('recurrenceSummary.weeklyN', { count: n(interval), days: label });
      break;
    }
    case 'monthly': {
      const day = n(rule.dayOfMonth ?? 1);
      core =
        interval === 1
          ? t('recurrenceSummary.monthly', { day })
          : t('recurrenceSummary.monthlyN', { count: n(interval), day });
      break;
    }
    case 'yearly':
      core =
        interval === 1
          ? t('recurrenceSummary.yearly')
          : t('recurrenceSummary.yearlyN', { count: n(interval) });
      break;
  }

  const end = rule.endCondition;
  if (end?.type === 'afterCount') {
    return `${core} · ${t('recurrenceSummary.forCount', { count: n(end.count) })}`;
  }
  if (end?.type === 'onDate') {
    const date = parseIso(end.date);
    if (date) {
      const formatted = date.toLocaleDateString(language === 'ur' ? 'ur-PK' : undefined, {
        day: 'numeric',
        month: 'short',
      });
      return `${core} · ${t('recurrenceSummary.untilDate', { date: formatted })}`;
    }
  }
  return core;
}
