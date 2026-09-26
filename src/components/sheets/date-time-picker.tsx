import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { weekdayNames } from '@/core/parse/recurrence';
import {
  addDays,
  addMinutes,
  addMonths,
  daysInMonth,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from '@/core/util/time';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

import { Icon, type IconName } from '../primitives/icon';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

/**
 * Date and time pickers drawn in JS rather than with the platform picker, so
 * they look and behave the same on iOS, Android and the web (where the
 * native picker renders nothing). Everything is a tap target — no wheels to
 * scroll inside an already scrolling sheet.
 */

/** One tappable grid cell: a day, an hour or a minute. */
function Cell({
  label,
  selected,
  muted,
  disabled,
  today,
  onPress,
  accessibilityLabel,
  width,
}: {
  label: string;
  selected: boolean;
  muted?: boolean;
  disabled?: boolean;
  today?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  width: `${number}%`;
}) {
  const colors = useColors();
  return (
    <View style={{ width, padding: 2 }}>
      <Touchable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ selected, disabled }}
        accessibilityLabel={accessibilityLabel ?? label}
        style={{
          height: 40,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radius.md,
          backgroundColor: selected ? colors.accent : 'transparent',
          borderWidth: today && !selected ? 1 : 0,
          borderColor: colors.accent,
          opacity: disabled ? 0.3 : 1,
        }}
      >
        <Text
          variant="label"
          center
          color={selected ? 'onAccent' : muted ? 'textTertiary' : 'text'}
        >
          {label}
        </Text>
      </Touchable>
    </View>
  );
}

function RoundButton({
  icon,
  onPress,
  accessibilityLabel,
  directional,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  directional?: boolean;
}) {
  const colors = useColors();
  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Icon name={icon} size={22} color="text" directional={directional} />
    </Touchable>
  );
}

/** Month grid. Days before today are disabled — a reminder in the past never fires. */
export function CalendarPicker({
  value,
  now,
  onChange,
}: {
  value: Date;
  now: Date;
  onChange: (date: Date) => void;
}) {
  const { t, n, language, direction } = useI18n();
  const { monthLabel } = useFormatters();
  const [month, setMonth] = useState(() => startOfMonth(value));

  const cells = useMemo(() => {
    const first = startOfMonth(month);
    const gridStart = startOfWeek(first);
    const needed = Math.ceil((first.getDay() + daysInMonth(month)) / 7) * 7;
    return Array.from({ length: needed }, (_, index) => addDays(gridStart, index));
  }, [month]);

  const today = startOfDay(now);
  const canGoBack = month > startOfMonth(now);
  const names = weekdayNames(language);

  return (
    <View style={{ gap: space.sm }}>
      <View style={[row(direction), { alignItems: 'center', justifyContent: 'space-between' }]}>
        <View style={{ opacity: canGoBack ? 1 : 0.3 }}>
          <RoundButton
            icon="chevron-left"
            directional
            accessibilityLabel={t('picker.prevMonth')}
            onPress={() => canGoBack && setMonth(addMonths(month, -1))}
          />
        </View>
        <Text variant="bodyStrong">{monthLabel(month)}</Text>
        <RoundButton
          icon="chevron-right"
          directional
          accessibilityLabel={t('picker.nextMonth')}
          onPress={() => setMonth(addMonths(month, 1))}
        />
      </View>

      <View style={[row(direction)]}>
        {names.map((name) => (
          <View key={name} style={{ width: '14.2857%' }}>
            <Text variant="micro" color="textTertiary" center>
              {name}
            </Text>
          </View>
        ))}
      </View>

      <View style={[row(direction), { flexWrap: 'wrap' }]}>
        {cells.map((day) => (
          <Cell
            key={day.toISOString()}
            width="14.2857%"
            label={n(day.getDate())}
            selected={isSameDay(day, value)}
            today={isSameDay(day, today)}
            muted={day.getMonth() !== month.getMonth()}
            disabled={day < today}
            accessibilityLabel={day.toDateString()}
            onPress={() => {
              const next = new Date(value);
              next.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
              onChange(next);
              if (day.getMonth() !== month.getMonth()) setMonth(startOfMonth(day));
            }}
          />
        ))}
      </View>
    </View>
  );
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 12 }, (_, index) => index * 5);

/** Hour, minute and AM/PM as tap grids, with ±1 minute for exact times. */
export function TimePicker({ value, onChange }: { value: Date; onChange: (date: Date) => void }) {
  const { t, n, direction } = useI18n();
  const { time } = useFormatters();
  const colors = useColors();

  const hours24 = value.getHours();
  const isPm = hours24 >= 12;
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minute = value.getMinutes();

  const set = (hours: number, minutes: number) => {
    const next = new Date(value);
    next.setHours(hours, minutes, 0, 0);
    onChange(next);
  };
  const setHour12 = (hour: number) => set((hour % 12) + (isPm ? 12 : 0), minute);
  const setPm = (pm: boolean) => set((hours24 % 12) + (pm ? 12 : 0), minute);
  const nudge = (delta: number) => {
    // Stay on the same day when stepping past midnight.
    const next = addMinutes(value, delta);
    set(next.getHours(), next.getMinutes());
  };

  return (
    <View style={{ gap: space.md }}>
      <View
        style={[row(direction), { alignItems: 'center', justifyContent: 'center', gap: space.lg }]}
      >
        <RoundButton
          icon="minus"
          accessibilityLabel={t('picker.minusMinute')}
          onPress={() => nudge(-1)}
        />
        <Text variant="display" style={{ minWidth: 140, textAlign: 'center' }}>
          {time(value)}
        </Text>
        <RoundButton
          icon="plus"
          accessibilityLabel={t('picker.plusMinute')}
          onPress={() => nudge(1)}
        />
      </View>

      <View style={[row(direction), { gap: space.sm, justifyContent: 'center' }]}>
        {[false, true].map((pm) => (
          <Touchable
            key={String(pm)}
            onPress={() => setPm(pm)}
            accessibilityRole="button"
            accessibilityState={{ selected: pm === isPm }}
            style={{
              paddingVertical: space.sm,
              paddingHorizontal: space.xl,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: pm === isPm ? colors.accent : colors.border,
              backgroundColor: pm === isPm ? colors.accent : 'transparent',
            }}
          >
            <Text variant="label" color={pm === isPm ? 'onAccent' : 'textSecondary'}>
              {pm ? t('picker.pm') : t('picker.am')}
            </Text>
          </Touchable>
        ))}
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="micro" color="textTertiary">
          {t('picker.hour')}
        </Text>
        <View style={[row(direction), { flexWrap: 'wrap' }]}>
          {HOURS.map((hour) => (
            <Cell
              key={hour}
              width="16.6667%"
              label={n(hour)}
              selected={hour === hour12}
              onPress={() => setHour12(hour)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="micro" color="textTertiary">
          {t('picker.minute')}
        </Text>
        <View style={[row(direction), { flexWrap: 'wrap' }]}>
          {MINUTES.map((option) => (
            <Cell
              key={option}
              width="16.6667%"
              label={n(`:${String(option).padStart(2, '0')}`)}
              selected={option === minute}
              onPress={() => set(hours24, option)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}
