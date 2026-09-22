import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Icon } from '@/components/primitives/icon';
import { Screen } from '@/components/primitives/screen';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { ContextSheet } from '@/components/sheets/context-sheet';
import { DateTimeSheet } from '@/components/sheets/datetime-sheet';
import { RecurrenceSheet } from '@/components/sheets/recurrence-sheet';
import { SnoozeSheet } from '@/components/sheets/snooze-sheet';
import { createNote } from '@/core/models/defaults';
import type { Reminder } from '@/core/models/types';
import { describeRecurrence } from '@/core/parse/recurrence';
import { useActions, useSettings, useStore } from '@/core/store';
import { isUrduReadbackAvailable, speak, stopSpeaking } from '@/core/speech/tts';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

export default function ReminderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const actions = useActions();
  const settings = useSettings();
  const i18n = useI18n();
  const { t, direction } = i18n;
  const colors = useColors();
  const { dayLabel, time, relativeFromIso } = useFormatters();

  const reminder = useMemo(
    () => state.reminders.find((item) => item.id === id),
    [state.reminders, id],
  );

  const [title, setTitle] = useState(reminder?.title ?? '');
  const [dateSheet, setDateSheet] = useState(false);
  const [repeatSheet, setRepeatSheet] = useState(false);
  const [contextSheet, setContextSheet] = useState(false);
  const [snoozeSheet, setSnoozeSheet] = useState(false);
  const [readback, setReadback] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Re-seed the title when a different reminder is opened; see the note screen
  // for why this runs during render rather than in an effect.
  const [loadedId, setLoadedId] = useState(reminder?.id);
  if (reminder && reminder.id !== loadedId) {
    setLoadedId(reminder.id);
    setTitle(reminder.title);
  }

  useEffect(() => {
    void isUrduReadbackAvailable().then(setReadback);
    return () => stopSpeaking();
  }, []);

  if (!reminder) {
    return (
      <Screen title={t('detail.reminderTitle')} onBack={() => router.back()}>
        <View style={{ padding: space.lg }}>
          <Text variant="body" color="textSecondary">
            {t('reminders.deleted')}
          </Text>
        </View>
      </Screen>
    );
  }

  const patch = (changes: Partial<Reminder>) => actions.saveReminder({ ...reminder, ...changes });

  const dueDate = reminder.dueAt ? new Date(reminder.dueAt) : undefined;
  const whenLabel = dueDate
    ? reminder.isAllDay
      ? dayLabel(dueDate)
      : `${dayLabel(dueDate)} · ${time(dueDate)}`
    : t('detail.someday');

  const linkedNote = state.notes.find((note) => note.id === reminder.linkedNoteId);

  const createLinkedNote = async () => {
    const note = await actions.saveNote(
      createNote({
        title: reminder.title,
        body: reminder.context.note ?? '',
        language: reminder.language,
        linkedReminderIds: [reminder.id],
      }),
    );
    await actions.linkNoteToReminder(note.id, reminder.id);
    router.push({ pathname: '/note/[id]', params: { id: note.id } });
  };

  return (
    <Screen
      title={t('detail.reminderTitle')}
      onBack={() => router.back()}
      right={
        <Touchable
          onPress={async () => {
            await actions.deleteReminder(reminder.id);
            router.back();
          }}
          accessibilityLabel={t('common.delete')}
          hitSlop={12}
        >
          <Icon name="trash-can-outline" size={22} color="danger" />
        </Touchable>
      }
    >
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 120 }}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={() => title.trim() && title !== reminder.title && patch({ title: title.trim() })}
          multiline
          placeholder={t('notes.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          style={{
            fontSize: 23,
            lineHeight: 34,
            color: colors.text,
            textAlign: direction === 'rtl' ? 'right' : 'left',
          }}
          accessibilityLabel={t('review.titleLabel')}
        />

        <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
          <Chip
            icon={reminder.status === 'completed' ? 'check-circle' : 'circle-outline'}
            label={t(`status.${reminder.status}`)}
            tone={reminder.status === 'completed' ? 'success' : 'outline'}
            onPress={() =>
              reminder.status === 'completed'
                ? actions.reopenReminder(reminder.id)
                : actions.completeReminder(reminder.id)
            }
          />
          <Chip
            icon="sleep"
            label={t('reminders.snooze')}
            tone="outline"
            onPress={() => setSnoozeSheet(true)}
          />
          {readback && settings.urduReadback ? (
            <Chip
              icon={speaking ? 'stop' : 'volume-high'}
              label={t('detail.readback')}
              tone="outline"
              onPress={() => {
                if (speaking) {
                  stopSpeaking();
                  setSpeaking(false);
                  return;
                }
                setSpeaking(true);
                void speak(reminder.title, {
                  language: 'ur',
                  onDone: () => setSpeaking(false),
                  onError: () => setSpeaking(false),
                });
              }}
            />
          ) : null}
        </View>

        <Row
          label={t('detail.when')}
          value={whenLabel}
          onPress={() => setDateSheet(true)}
          icon="calendar-outline"
        />
        <Row
          label={t('detail.repeat')}
          value={
            reminder.repeatRule ? describeRecurrence(reminder.repeatRule, i18n) : t('repeat.never')
          }
          onPress={() => setRepeatSheet(true)}
          icon="repeat"
        />

        {/* Context */}
        <View style={{ gap: space.sm }}>
          <View style={[row(direction), { alignItems: 'center', justifyContent: 'space-between' }]}>
            <Text variant="label" color="textSecondary">
              {t('detail.context')}
            </Text>
            <Touchable
              onPress={() => setContextSheet(true)}
              accessibilityLabel={t('detail.addContext')}
              hitSlop={10}
            >
              <Text variant="label" color="accent">
                {t('common.edit')}
              </Text>
            </Touchable>
          </View>

          {reminder.context.note ? (
            <Text variant="body" color="textSecondary">
              {reminder.context.note}
            </Text>
          ) : null}

          <View style={[row(direction), { gap: space.xs, flexWrap: 'wrap' }]}>
            {reminder.context.person ? (
              <Chip small icon="account-outline" label={reminder.context.person.name} />
            ) : null}
            {reminder.context.place ? (
              <Chip small icon="map-marker-outline" label={reminder.context.place.name} />
            ) : null}
            <Chip small icon="flag-outline" label={t(`priority.${reminder.priority}`)} />
            {reminder.tags.map((tagId) => {
              const tag = state.tags.find((item) => item.id === tagId);
              return tag ? <Chip key={tagId} small icon="tag-outline" label={tag.name} /> : null;
            })}
          </View>

          {reminder.context.photoRefs.length > 0 ? (
            <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
              {reminder.context.photoRefs.map((ref) => (
                <Image
                  key={ref.id}
                  source={{ uri: ref.uri }}
                  style={{ width: 88, height: 88, borderRadius: radius.md }}
                  contentFit="cover"
                />
              ))}
            </View>
          ) : null}
        </View>

        {/* Linked note */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('detail.linkedNote')}
          </Text>
          {linkedNote ? (
            <Touchable
              onPress={() => router.push({ pathname: '/note/[id]', params: { id: linkedNote.id } })}
              accessibilityLabel={linkedNote.title || t('notes.untitled')}
              style={[
                row(direction),
                {
                  alignItems: 'center',
                  gap: space.sm,
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: radius.md,
                  padding: space.md,
                },
              ]}
            >
              <Icon name="note-text-outline" size={18} color="accent" />
              <Text variant="body" style={{ flex: 1 }}>
                {linkedNote.title || t('notes.untitled')}
              </Text>
              <Icon name="chevron-right" size={20} color="textTertiary" directional />
            </Touchable>
          ) : (
            <Button
              label={t('notes.newNote')}
              variant="secondary"
              icon="note-plus-outline"
              onPress={createLinkedNote}
            />
          )}
        </View>

        {/* Activity */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('detail.history')}
          </Text>
          {reminder.activity
            .slice()
            .reverse()
            .map((entry) => (
              <View
                key={entry.id}
                style={[row(direction), { gap: space.sm, alignItems: 'center' }]}
              >
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: colors.borderStrong,
                  }}
                />
                <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
                  {activityLabel(entry.kind, entry.detail, t, dayLabel, time)}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {relativeFromIso(entry.at)}
                </Text>
              </View>
            ))}
          <Text variant="caption" color="textTertiary">
            {t('detail.createdVia', {
              method: t(reminder.createdVia === 'voice' ? 'detail.viaVoice' : 'detail.viaText'),
            })}
          </Text>
        </View>
      </ScrollView>

      <DateTimeSheet
        visible={dateSheet}
        onClose={() => setDateSheet(false)}
        value={{ date: dueDate, isAllDay: reminder.isAllDay ?? false }}
        onChange={(value) =>
          patch({
            dueAt: value.date?.toISOString(),
            isAllDay: value.isAllDay,
            status: 'open',
            snoozeUntil: undefined,
          })
        }
      />
      <RecurrenceSheet
        visible={repeatSheet}
        onClose={() => setRepeatSheet(false)}
        rule={reminder.repeatRule}
        followUp={reminder.followUp}
        dueAt={reminder.dueAt}
        onChange={(rule, followUp) => patch({ repeatRule: rule, followUp })}
      />
      <ContextSheet
        visible={contextSheet}
        onClose={() => setContextSheet(false)}
        context={reminder.context}
        priority={reminder.priority}
        tags={reminder.tags}
        onApply={(next) =>
          patch({ context: next.context, priority: next.priority, tags: next.tags })
        }
      />
      <SnoozeSheet
        visible={snoozeSheet}
        onClose={() => setSnoozeSheet(false)}
        from={dueDate}
        onPick={(until) => actions.snoozeReminder(reminder.id, until)}
      />
    </Screen>
  );
}

function activityLabel(
  kind: string,
  detail: string | undefined,
  t: ReturnType<typeof useI18n>['t'],
  dayLabel: (date: Date) => string,
  time: (date: Date) => string,
): string {
  const when = detail ? `${dayLabel(new Date(detail))} · ${time(new Date(detail))}` : '';
  switch (kind) {
    case 'created':
      return t('detail.historyCreated');
    case 'completed':
      return t('detail.historyCompleted');
    case 'reopened':
      return t('detail.historyReopened');
    case 'snoozed':
      return t('detail.historySnoozed', { time: when });
    case 'rescheduled':
      return t('detail.historyRescheduled', { time: when });
    case 'rolled':
      return t('detail.historyRolled');
    default:
      return t('detail.historyEdited');
  }
}

function Row({
  label,
  value,
  onPress,
  icon,
}: {
  label: string;
  value: string;
  onPress: () => void;
  icon: React.ComponentProps<typeof Icon>['name'];
}) {
  const { direction } = useI18n();
  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={`${label}: ${value}`}
      style={[row(direction), { alignItems: 'center', gap: space.md, minHeight: 48 }]}
    >
      <Icon name={icon} size={20} color="textTertiary" />
      <View style={{ flex: 1 }}>
        <Text variant="caption" color="textTertiary">
          {label}
        </Text>
        <Text variant="body">{value}</Text>
      </View>
      <Icon name="chevron-right" size={20} color="textTertiary" directional />
    </Touchable>
  );
}
