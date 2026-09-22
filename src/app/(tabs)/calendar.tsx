import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip } from '@/components/primitives/chip';
import { EmptyState } from '@/components/primitives/empty-state';
import { Icon } from '@/components/primitives/icon';
import { Screen, SectionHeader, TAB_BAR_CLEARANCE } from '@/components/primitives/screen';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { ReminderRow } from '@/components/reminders/reminder-row';
import { useActions, useStore } from '@/core/store';
import { bucketByDay, remindersOnDay } from '@/core/store/selectors';
import {
  addDays,
  addMonths,
  dayKey,
  daysInMonth,
  isSameDay,
  startOfMonth,
  startOfWeek,
} from '@/core/util/time';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';
import { weekdayNames } from '@/core/parse/recurrence';

type Mode = 'month' | 'week';

export default function CalendarScreen() {
  const { state } = useStore();
  const actions = useActions();
  const { t, n, direction, language } = useI18n();
  const colors = useColors();
  const { monthLabel, dayLabel } = useFormatters();

  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(new Date());
  const [selected, setSelected] = useState(new Date());

  const buckets = useMemo(() => bucketByDay(state.reminders), [state.reminders]);
  const dayItems = useMemo(
    () => remindersOnDay(state.reminders, selected),
    [state.reminders, selected],
  );

  /** Six weeks covers every month layout without the grid changing height. */
  const cells = useMemo(() => {
    if (mode === 'week') {
      const start = startOfWeek(anchor);
      return Array.from({ length: 7 }, (_, index) => addDays(start, index));
    }
    const first = startOfMonth(anchor);
    const gridStart = startOfWeek(first);
    const needed = Math.ceil((first.getDay() + daysInMonth(anchor)) / 7) * 7;
    return Array.from({ length: needed }, (_, index) => addDays(gridStart, index));
  }, [anchor, mode]);

  const step = (delta: number) =>
    setAnchor((current) =>
      mode === 'month' ? addMonths(current, delta) : addDays(current, delta * 7),
    );

  const names = weekdayNames(language);
  const orderedNames = direction === 'rtl' ? [...names].reverse() : names;

  return (
    <Screen title={t('calendar.title')} showTopBarActions>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}>
        <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
          <View style={[row(direction), { alignItems: 'center', justifyContent: 'space-between' }]}>
            <Touchable onPress={() => step(-1)} accessibilityLabel={t('common.back')} hitSlop={12}>
              <Icon name="chevron-left" size={26} color="text" directional />
            </Touchable>
            <Text variant="heading" display>
              {monthLabel(anchor)}
            </Text>
            <Touchable onPress={() => step(1)} accessibilityLabel={t('common.next')} hitSlop={12}>
              <Icon name="chevron-right" size={26} color="text" directional />
            </Touchable>
          </View>

          <View style={[row(direction), { gap: space.sm, alignItems: 'center' }]}>
            <Chip
              label={t('calendar.month')}
              tone="outline"
              selected={mode === 'month'}
              onPress={() => setMode('month')}
            />
            <Chip
              label={t('calendar.week')}
              tone="outline"
              selected={mode === 'week'}
              onPress={() => setMode('week')}
            />
            <View style={{ flex: 1 }} />
            <Chip
              label={t('calendar.goToToday')}
              tone="accent"
              onPress={() => {
                const today = new Date();
                setAnchor(today);
                setSelected(today);
              }}
            />
          </View>

          <View style={[row(direction), { justifyContent: 'space-between' }]}>
            {orderedNames.map((name) => (
              <Text
                key={name}
                variant="micro"
                color="textTertiary"
                center
                style={{ width: `${100 / 7}%` }}
              >
                {name}
              </Text>
            ))}
          </View>

          <View
            style={{
              flexDirection: direction === 'rtl' ? 'row-reverse' : 'row',
              flexWrap: 'wrap',
              rowGap: space.xs,
            }}
          >
            {cells.map((date) => {
              const count = buckets.get(dayKey(date))?.length ?? 0;
              const isSelected = isSameDay(date, selected);
              const isToday = isSameDay(date, new Date());
              const outside = mode === 'month' && date.getMonth() !== anchor.getMonth();

              return (
                <Touchable
                  key={date.toISOString()}
                  onPress={() => setSelected(date)}
                  accessibilityLabel={`${dayLabel(date)} · ${count === 1 ? t('calendar.itemCountOne') : t('calendar.itemCount', { count: n(count) })}`}
                  accessibilityState={{ selected: isSelected }}
                  style={{ width: `${100 / 7}%`, alignItems: 'center' }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 44,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      backgroundColor: isSelected ? colors.accent : 'transparent',
                      borderWidth: isToday && !isSelected ? 1 : 0,
                      borderColor: colors.accentBorder,
                      opacity: outside ? 0.35 : 1,
                    }}
                  >
                    <Text
                      variant="caption"
                      center
                      style={{ color: isSelected ? colors.onAccent : colors.text }}
                    >
                      {n(date.getDate())}
                    </Text>
                    <View style={{ height: 5, justifyContent: 'center' }}>
                      {count > 0 ? (
                        <View
                          style={{
                            width: count > 2 ? 14 : 5,
                            height: 5,
                            borderRadius: 3,
                            backgroundColor: isSelected ? colors.onAccent : colors.accent,
                          }}
                        />
                      ) : null}
                    </View>
                  </View>
                </Touchable>
              );
            })}
          </View>
        </View>

        <SectionHeader label={dayLabel(selected)} count={dayItems.length || undefined} />

        {dayItems.length === 0 ? (
          <EmptyState
            icon="calendar-blank-outline"
            title={t('calendar.noItemsTitle')}
            body={t('calendar.noItemsBody')}
            actionLabel={t('today.firstRunCta')}
            onAction={() => router.push('/capture')}
          />
        ) : (
          dayItems.map((reminder) => (
            <ReminderRow
              key={reminder.id}
              reminder={reminder}
              onPress={() =>
                router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } })
              }
              onToggleComplete={() =>
                reminder.status === 'completed'
                  ? actions.reopenReminder(reminder.id)
                  : actions.completeReminder(reminder.id)
              }
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
