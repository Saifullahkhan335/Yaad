import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/primitives/button';
import { EmptyState } from '@/components/primitives/empty-state';
import { Screen, SectionHeader, TAB_BAR_CLEARANCE } from '@/components/primitives/screen';
import { Segmented } from '@/components/primitives/segmented';
import { ListSkeleton } from '@/components/primitives/skeleton';
import { Text } from '@/components/primitives/text';
import { ReminderRow } from '@/components/reminders/reminder-row';
import { SnoozeSheet } from '@/components/sheets/snooze-sheet';
import { useActions, useStore } from '@/core/store';
import { filterReminders, groupByDay, type ReminderFilter } from '@/core/store/selectors';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

export default function RemindersScreen() {
  const { state } = useStore();
  const actions = useActions();
  const { t, n, direction } = useI18n();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { dayLabel } = useFormatters();

  const [filter, setFilter] = useState<ReminderFilter>('all');
  const [selection, setSelection] = useState<string[]>([]);
  const [snoozeOpen, setSnoozeOpen] = useState(false);

  const filtered = useMemo(
    () => filterReminders(state.reminders, filter, filter === 'completed' ? 'created' : 'soonest'),
    [state.reminders, filter],
  );
  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  const selecting = selection.length > 0;
  const toggleSelect = (id: string) =>
    setSelection((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  const runBulk = async (action: 'complete' | 'delete') => {
    for (const id of selection) {
      if (action === 'complete') await actions.completeReminder(id);
      else await actions.deleteReminder(id, { silent: true });
    }
    setSelection([]);
  };

  const options: { value: ReminderFilter; label: string }[] = [
    { value: 'all', label: t('reminders.filterAll') },
    { value: 'scheduled', label: t('reminders.filterScheduled') },
    { value: 'recurring', label: t('reminders.filterRecurring') },
    { value: 'someday', label: t('reminders.filterSomeday') },
    { value: 'completed', label: t('reminders.filterCompleted') },
  ];

  const empty = () => {
    if (filter === 'completed') {
      return (
        <EmptyState
          icon="check-all"
          title={t('reminders.emptyCompletedTitle')}
          body={t('reminders.emptyCompletedBody')}
        />
      );
    }
    if (filter === 'all' && state.reminders.length === 0) {
      return (
        <EmptyState
          icon="bell-outline"
          tone="inviting"
          title={t('reminders.emptyAllTitle')}
          body={t('reminders.emptyAllBody')}
          actionLabel={t('today.firstRunCta')}
          onAction={() => router.push('/capture')}
        />
      );
    }
    return (
      <EmptyState
        icon="filter-variant-remove"
        title={t('reminders.emptyFilterTitle')}
        body={t('reminders.emptyFilterBody')}
        actionLabel={t('common.clear')}
        onAction={() => setFilter('all')}
      />
    );
  };

  return (
    <Screen
      title={t('reminders.title')}
      showTopBarActions
      subtitle={selecting ? t('common.selected', { count: n(selection.length) }) : undefined}
    >
      <View style={{ paddingBottom: space.sm }}>
        <Segmented options={options} value={filter} onChange={setFilter} />
      </View>

      {!state.ready ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}>
          {empty()}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE + (selecting ? 72 : 0) }}
        >
          {groups.map((group) => (
            <View key={group.key}>
              <SectionHeader
                label={
                  group.key === 'someday'
                    ? t('detail.someday')
                    : dayLabel(new Date(`${group.key}T12:00:00`))
                }
                count={group.items.length}
              />
              {group.items.map((reminder) => (
                <ReminderRow
                  key={reminder.id}
                  reminder={reminder}
                  selectable={selecting}
                  selected={selection.includes(reminder.id)}
                  onToggleSelect={() => toggleSelect(reminder.id)}
                  onPress={() =>
                    router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } })
                  }
                  onToggleComplete={() =>
                    reminder.status === 'completed'
                      ? actions.reopenReminder(reminder.id)
                      : actions.completeReminder(reminder.id)
                  }
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {selecting ? (
        <View
          style={[
            row(direction),
            {
              position: 'absolute',
              left: space.lg,
              right: space.lg,
              bottom: insets.bottom + TAB_BAR_CLEARANCE - 36,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: space.sm,
              gap: space.sm,
              alignItems: 'center',
              justifyContent: 'space-between',
            },
          ]}
        >
          <Text variant="caption" color="textSecondary" style={{ paddingHorizontal: space.sm }}>
            {t('common.selected', { count: n(selection.length) })}
          </Text>
          <View style={[row(direction), { gap: space.xs }]}>
            <Button
              label={t('reminders.bulkSnooze')}
              variant="ghost"
              onPress={() => setSnoozeOpen(true)}
            />
            <Button
              label={t('reminders.bulkComplete')}
              variant="ghost"
              onPress={() => runBulk('complete')}
            />
            <Button
              label={t('reminders.bulkDelete')}
              variant="danger"
              onPress={() => runBulk('delete')}
            />
          </View>
        </View>
      ) : null}

      <SnoozeSheet
        visible={snoozeOpen}
        onClose={() => setSnoozeOpen(false)}
        onPick={async (until) => {
          for (const id of selection) await actions.snoozeReminder(id, until);
          setSelection([]);
        }}
      />
    </Screen>
  );
}
