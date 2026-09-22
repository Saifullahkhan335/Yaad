import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, View } from 'react-native';

import { useSettings } from '@/core/store';
import { addDays, startOfDay, withMinutesFromMidnight } from '@/core/util/time';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

import { Button } from '../primitives/button';
import { Chip } from '../primitives/chip';
import { Sheet } from '../primitives/sheet';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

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

/** Date and time picker with shortcuts and an explicit Someday option. */
export function DateTimeSheet({ visible, onClose, value, onChange }: DateTimeSheetProps) {
  const { t, direction } = useI18n();
  const settings = useSettings();
  const { dayLabel, time } = useFormatters();

  const [draft, setDraft] = useState<DateTimeValue>(value);
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);

  // `now` is frozen at open time so the shortcut times do not drift while the
  // sheet is on screen, and the clock is read in an event, not during render.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const onShow = () => {
    setDraft(value);
    setOpenedAt(Date.now());
  };

  const now = new Date(openedAt);
  const base = draft.date ?? withMinutesFromMidnight(now, settings.relativeTimes.evening);

  const shortcuts = [
    {
      key: 'today',
      label: t('common.today'),
      date: withMinutesFromMidnight(now, settings.relativeTimes.evening),
    },
    {
      key: 'tomorrow',
      label: t('common.tomorrow'),
      date: withMinutesFromMidnight(addDays(startOfDay(now), 1), settings.relativeTimes.morning),
    },
    {
      key: 'week',
      label: t('snooze.nextWeek'),
      date: withMinutesFromMidnight(addDays(startOfDay(now), 7), settings.relativeTimes.morning),
    },
  ];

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
          <View style={{ gap: space.sm }}>
            <PickerRow
              label={t('common.today')}
              value={dayLabel(draft.date, now)}
              onPress={() => setPicker('date')}
            />
            <PickerRow
              label={t('review.whenLabel')}
              value={draft.isAllDay ? t('today.noTime') : time(draft.date)}
              onPress={() => setPicker('time')}
            />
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
          <Text variant="caption" color="textSecondary">
            {t('review.noTimeFoundBody')}
          </Text>
        )}

        {picker ? (
          <DateTimePicker
            value={base}
            mode={picker}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, selected) => {
              if (Platform.OS !== 'ios') setPicker(null);
              if (event.type === 'dismissed' || !selected) return;
              const next = new Date(base);
              if (picker === 'date') {
                next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
              } else {
                next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
              }
              setDraft({ date: next, isAllDay: picker === 'time' ? false : draft.isAllDay });
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}

function PickerRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const { direction } = useI18n();
  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={`${label}: ${value}`}
      style={[
        row(direction),
        { alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
      ]}
    >
      <Text variant="body" color="textSecondary">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </Touchable>
  );
}
