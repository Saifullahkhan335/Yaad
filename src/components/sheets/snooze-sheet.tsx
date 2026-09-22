import React, { useState } from 'react';
import { View } from 'react-native';

import { useSettings } from '@/core/store';
import { addDays, addMinutes, startOfDay, withMinutesFromMidnight } from '@/core/util/time';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

import { Icon, type IconName } from '../primitives/icon';
import { Sheet } from '../primitives/sheet';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

export type SnoozeSheetProps = {
  visible: boolean;
  onClose: () => void;
  onPick: (until: Date) => void;
  /** Lets "this evening" fall on the right day for an overdue reminder. */
  from?: Date;
};

/**
 * Snooze options that read like times of day rather than arithmetic. The
 * contextual ones are dropped once they are already in the past.
 */
export function SnoozeSheet({ visible, onClose, onPick, from }: SnoozeSheetProps) {
  const { t, direction } = useI18n();
  const settings = useSettings();
  const { time, dayLabel } = useFormatters();

  // Frozen when the sheet opens: the options must not shift under the user's
  // finger, and the clock is read in an event, never during render.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const now = from ?? new Date(openedAt);

  const thisEvening = withMinutesFromMidnight(now, settings.relativeTimes.evening);
  const tomorrowMorning = withMinutesFromMidnight(
    addDays(startOfDay(now), 1),
    settings.relativeTimes.morning,
  );
  const nextWeek = withMinutesFromMidnight(
    addDays(startOfDay(now), 7),
    settings.relativeTimes.morning,
  );

  type SnoozeOptionRow = { key: string; label: string; at: Date; icon: IconName };

  // Annotated on the literal, not the variable: the trailing `.filter` would
  // otherwise widen `icon` to `string` before the annotation could apply.
  const options = (
    [
      { key: 'm10', label: t('snooze.tenMinutes'), at: addMinutes(now, 10), icon: 'timer-sand' },
      { key: 'h1', label: t('snooze.oneHour'), at: addMinutes(now, 60), icon: 'clock-outline' },
      { key: 'h3', label: t('snooze.threeHours'), at: addMinutes(now, 180), icon: 'clock-outline' },
      { key: 'evening', label: t('snooze.thisEvening'), at: thisEvening, icon: 'weather-sunset' },
      {
        key: 'tomorrow',
        label: t('snooze.tomorrowMorning'),
        at: tomorrowMorning,
        icon: 'weather-sunny',
      },
      { key: 'week', label: t('snooze.nextWeek'), at: nextWeek, icon: 'calendar-week' },
    ] as SnoozeOptionRow[]
  ).filter((option) => option.at.getTime() > openedAt);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('snooze.title')}
      onShow={() => setOpenedAt(Date.now())}
    >
      <View style={{ gap: space.xs, paddingTop: space.sm }}>
        {options.map((option) => (
          <Touchable
            key={option.key}
            onPress={() => {
              onPick(option.at);
              onClose();
            }}
            accessibilityLabel={option.label}
            style={[
              row(direction),
              {
                alignItems: 'center',
                gap: space.md,
                minHeight: 52,
                paddingHorizontal: space.sm,
              },
            ]}
          >
            <Icon name={option.icon} size={20} color="accent" />
            <Text variant="body" style={{ flex: 1 }}>
              {option.label}
            </Text>
            <Text variant="caption" color="textTertiary">
              {`${dayLabel(option.at, now)} · ${time(option.at)}`}
            </Text>
          </Touchable>
        ))}
      </View>
    </Sheet>
  );
}
