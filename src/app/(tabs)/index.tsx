import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { NoteCard } from '@/components/notes/note-card';
import { EmptyState } from '@/components/primitives/empty-state';
import { Screen, SectionHeader, TAB_BAR_CLEARANCE } from '@/components/primitives/screen';
import { ListSkeleton } from '@/components/primitives/skeleton';
import { ReminderRow } from '@/components/reminders/reminder-row';
import type { Reminder } from '@/core/models/types';
import { useActions, useStore } from '@/core/store';
import { groupForToday } from '@/core/store/selectors';
import { space } from '@/design/tokens';
import { useI18n } from '@/i18n';

function greetingKey(hour: number) {
  if (hour < 5) return 'today.greetingNight' as const;
  if (hour < 12) return 'today.greetingMorning' as const;
  if (hour < 17) return 'today.greetingAfternoon' as const;
  if (hour < 22) return 'today.greetingEvening' as const;
  return 'today.greetingNight' as const;
}

export default function TodayScreen() {
  const { state } = useStore();
  const actions = useActions();
  const { t } = useI18n();
  const [refreshing, setRefreshing] = useState(false);

  // Recomputed per render so the sections stay honest as time passes; a pull to
  // refresh is the manual nudge.
  const now = useMemo(() => new Date(), [refreshing, state.reminders]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(
    () => groupForToday(state.reminders, state.notes, now),
    [state.reminders, state.notes, now],
  );

  const hasAnything = state.reminders.length > 0 || state.notes.length > 0;

  const onRefresh = async () => {
    setRefreshing(true);
    await actions.reload();
    setRefreshing(false);
  };

  const openReminder = (reminder: Reminder) =>
    router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } });

  const renderSection = (labelKey: Parameters<typeof t>[0], items: Reminder[]) => {
    if (items.length === 0) return null;
    return (
      <View key={labelKey}>
        <SectionHeader label={t(labelKey)} count={items.length} />
        {items.map((reminder) => (
          <ReminderRow
            key={reminder.id}
            reminder={reminder}
            onPress={() => openReminder(reminder)}
            onToggleComplete={() => actions.completeReminder(reminder.id)}
          />
        ))}
      </View>
    );
  };

  return (
    <Screen title={t('today.title')} subtitle={t(greetingKey(now.getHours()))} showTopBarActions>
      {!state.ready ? (
        <ListSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {!hasAnything ? (
            <EmptyState
              icon="microphone-outline"
              tone="inviting"
              title={t('today.firstRunTitle')}
              body={t('today.firstRunBody')}
              actionLabel={t('today.firstRunCta')}
              onAction={() => router.push('/capture')}
            />
          ) : groups.isAllClear ? (
            <>
              <EmptyState
                icon="check-circle-outline"
                title={t('today.allClearTitle')}
                body={t('today.allClearBody')}
              />
              {groups.pinnedNotes.length > 0 ? <PinnedNotes notes={groups.pinnedNotes} /> : null}
            </>
          ) : (
            <>
              {renderSection('today.overdue', groups.overdue)}
              {renderSection('today.nowSoon', groups.nowSoon)}
              {renderSection('today.laterToday', groups.laterToday)}
              {renderSection('today.noTime', groups.anytime)}
              {groups.pinnedNotes.length > 0 ? <PinnedNotes notes={groups.pinnedNotes} /> : null}
            </>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

function PinnedNotes({ notes }: { notes: React.ComponentProps<typeof NoteCard>['note'][] }) {
  const { t } = useI18n();
  return (
    <View>
      <SectionHeader label={t('today.pinnedNotes')} count={notes.length} />
      <View style={{ gap: space.sm, paddingHorizontal: space.lg }}>
        {notes.map((note) => (
          <NoteCard
            key={note.id}
            note={note}
            layout="list"
            onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
          />
        ))}
      </View>
    </View>
  );
}
