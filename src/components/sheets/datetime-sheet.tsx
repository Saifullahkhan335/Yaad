import React, { useState } from 'react';
import { View } from 'react-native';

import { useSettings } from '@/core/store';
import { addDays, addMinutes, startOfDay, withMinutesFromMidnight } from '@/core/util/time';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

import { Button } from '../primitives/button';
import { Chip } from '../primitives/chip';
import { Segmented } from '../primitives/segmented';
import { Sheet } from '../primitives/sheet';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';
import { CalendarPicker, TimePicker } from './date-time-picker';

export type DateTimeValue = {
  /** `undefined` means Someday — a real answer, not a missing one. */
  date?: Date;
  isAllDay: boolean;
};

export type DateTimeSheetProps = {
  visible: boolean;
  onClose: () => void;
  value: DateTimeValue;
  onChange: (value: DateTimeValue) => void;
};

/** Rounds up to the next five minutes, so "in 15 min" lands on a clean time. */
function roundUpToFive(date: Date): Date {
  const out = new Date(date);
  out.setSeconds(0, 0);
  const remainder = out.getMinutes() % 5;
  return remainder ? addMinutes(out, 5 - remainder) : out;
}

/**
 * Date and time picker: one-tap shortcuts for the common cases, then a month
 * calendar and an hour/minute grid for anything exact.
 */
export function DateTimeSheet({ visible, onClose, value, onChange }: DateTimeSheetProps) {
  const { t, n, direction } = useI18n();
  const settings = useSettings();
  const { dayLabel, time } = useFormatters();

  const [draft, setDraft] = useState<DateTimeValue>(value);
  const [tab, setTab] = useState<'date' | 'time'>('date');

  // `now` is frozen at open time so the shortcut times do not drift while the
  // sheet is on screen, and the clock is read in an event, not during render.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const onShow = () => {
    setDraft(value);
    setTab('date');
    setOpenedAt(Date.now());
  };

  const now = new Date(openedAt);
  const soon = roundUpToFive(now);

  const shortcuts = [
    { key: 'in15', label: t('time.inMinutes', { count: n(15) }), date: addMinutes(soon, 15) },
    { key: 'in30', label: t('time.inMinutes', { count: n(30) }), date: addMinutes(soon, 30) },
    { key: 'in60', label: t('time.inHours', { count: n(1) }), date: addMinutes(soon, 60) },
    { key: 'in180', label: t('time.inHours', { count: n(3) }), date: addMinutes(soon, 180) },
    {
      key: 'evening',
      label: t('snooze.thisEvening'),
      date: withMinutesFromMidnight(now, settings.relativeTimes.evening),
    },
    {
      key: 'tomorrow',
      label: t('snooze.tomorrowMorning'),
      date: withMinutesFromMidnight(addDays(startOfDay(now), 1), settings.relativeTimes.morning),
    },
    {
      key: 'week',
      label: t('snooze.nextWeek'),
      date: withMinutesFromMidnight(addDays(startOfDay(now), 7), settings.relativeTimes.morning),
    },
  ].filter((shortcut) => shortcut.date > now);

  const setDate = (date: Date) => setDraft({ ...draft, date });
  const setTime = (date: Date) => setDraft({ date, isAllDay: false });

  const isPast = draft.date && !draft.isAllDay && draft.date < now;

  const apply = () => {
    onChange(draft);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={onShow}
      title={t('detail.when')}
      footer={<Button label={t('common.apply')} onPress={apply} full />}
    >
      <View style={{ gap: space.lg, paddingTop: space.sm }}>
        <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
          {shortcuts.map((shortcut) => (
            <Chip
              key={shortcut.key}
              label={shortcut.label}
              tone="outline"
              selected={draft.date?.getTime() === shortcut.date.getTime() && !draft.isAllDay}
              onPress={() => setDraft({ date: shortcut.date, isAllDay: false })}
            />
          ))}
          <Chip
            label={t('detail.someday')}
            tone="outline"
            selected={!draft.date}
            onPress={() => setDraft({ date: undefined, isAllDay: false })}
          />
        </View>

        {draft.date ? (
          <View style={{ gap: space.md }}>
            <View style={{ gap: space.xs }}>
              <Text variant="title" display>
                {draft.isAllDay
                  ? dayLabel(draft.date, now)
                  : `${dayLabel(draft.date, now)} · ${time(draft.date)}`}
              </Text>
              {isPast ? (
                <Text variant="caption" color="warning">
                  {t('picker.inPast')}
                </Text>
              ) : null}
            </View>

            <Segmented
              scrollable={false}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'date', label: t('picker.date') },
                { value: 'time', label: t('picker.time') },
              ]}
            />

            {tab === 'date' ? (
              <CalendarPicker
                key={openedAt}
                value={draft.date}
                now={now}
                onChange={(date) => {
                  setDate(date);
                  setTab('time');
                }}
              />
            ) : (
              <TimePicker value={draft.date} onChange={setTime} />
            )}

            <Touchable
              onPress={() => setDraft({ ...draft, isAllDay: !draft.isAllDay })}
              accessibilityRole="switch"
              accessibilityState={{ checked: draft.isAllDay }}
              style={[
                row(direction),
                { alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
              ]}
            >
              <Chip
                small
                icon={draft.isAllDay ? 'checkbox-marked' : 'checkbox-blank-outline'}
                tone={draft.isAllDay ? 'accent' : 'outline'}
              />
              <Text variant="body">{t('today.noTime')}</Text>
            </Touchable>
          </View>
        ) : (
          <View style={{ gap: space.md, alignItems: 'flex-start' }}>
            <Text variant="caption" color="textSecondary">
              {t('review.noTimeFoundBody')}
            </Text>
            <Chip
              icon="calendar-clock"
              label={t('snooze.pickTime')}
              tone="accent"
              onPress={() =>
                setDraft({
                  date: withMinutesFromMidnight(now, settings.relativeTimes.evening),
                  isAllDay: false,
                })
              }
            />
          </View>
        )}
      </View>
    </Sheet>
  );
}
