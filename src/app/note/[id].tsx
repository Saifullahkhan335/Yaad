import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Icon } from '@/components/primitives/icon';
import { Screen } from '@/components/primitives/screen';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { DateTimeSheet } from '@/components/sheets/datetime-sheet';
import { VoiceClipRecorder } from '@/components/sheets/voice-clip-recorder';
import { createReminder } from '@/core/models/defaults';
import type { ChecklistItem, Note } from '@/core/models/types';
import { useActions, useStore } from '@/core/store';
import { newId } from '@/core/util/id';
import { deleteMedia, persistMedia } from '@/core/util/media';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';
import * as ImagePicker from 'expo-image-picker';

export default function NoteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const actions = useActions();
  const { t, direction } = useI18n();
  const colors = useColors();
  const { dayLabel, time } = useFormatters();

  const note = useMemo(() => state.notes.find((item) => item.id === id), [state.notes, id]);

  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [newItem, setNewItem] = useState('');
  const [remindSheet, setRemindSheet] = useState(false);

  // Re-seed the editable fields when a different note is opened. Adjusting
  // state during render is React's documented pattern for this; an effect would
  // render the previous note's text for a frame first.
  const [loadedId, setLoadedId] = useState(note?.id);
  if (note && note.id !== loadedId) {
    setLoadedId(note.id);
    setTitle(note.title);
    setBody(note.body);
  }

  if (!note) {
    return (
      <Screen title={t('detail.noteTitle')} onBack={() => router.back()}>
        <View style={{ padding: space.lg }}>
          <Text variant="body" color="textSecondary">
            {t('notes.deleted')}
          </Text>
        </View>
      </Screen>
    );
  }

  const patch = (changes: Partial<Note>) => actions.saveNote({ ...note, ...changes });

  const addChecklistItem = () => {
    const text = newItem.trim();
    if (!text) return;
    patch({ checklist: [...note.checklist, { id: newId('c'), text, done: false }] });
    setNewItem('');
  };

  const toggleItem = (item: ChecklistItem) =>
    patch({
      checklist: note.checklist.map((entry) =>
        entry.id === item.id ? { ...entry, done: !entry.done } : entry,
      ),
    });

  const removeItem = (item: ChecklistItem) =>
    patch({ checklist: note.checklist.filter((entry) => entry.id !== item.id) });

  const addPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    patch({ media: [...note.media, persistMedia(result.assets[0].uri, 'image')] });
  };

  const linkedReminders = state.reminders.filter((reminder) =>
    note.linkedReminderIds.includes(reminder.id),
  );

  const createReminderFromNote = async (date: Date | undefined, isAllDay: boolean) => {
    const reminder = await actions.saveReminder(
      createReminder({
        title: note.title || t('notes.untitled'),
        dueAt: date?.toISOString(),
        isAllDay,
        language: note.language,
        createdVia: 'text',
        linkedNoteId: note.id,
      }),
    );
    await actions.linkNoteToReminder(note.id, reminder.id);
  };

  return (
    <Screen
      title={t('detail.noteTitle')}
      onBack={() => router.back()}
      right={
        <View style={[row(direction), { gap: space.lg, alignItems: 'center' }]}>
          <Touchable
            onPress={() => patch({ pinned: !note.pinned })}
            accessibilityLabel={t(note.pinned ? 'notes.unpin' : 'notes.pin')}
            hitSlop={12}
          >
            <Icon
              name={note.pinned ? 'pin' : 'pin-outline'}
              size={22}
              color={note.pinned ? 'accent' : 'textSecondary'}
            />
          </Touchable>
          <Touchable
            onPress={async () => {
              await actions.deleteNote(note.id);
              router.back();
            }}
            accessibilityLabel={t('common.delete')}
            hitSlop={12}
          >
            <Icon name="trash-can-outline" size={22} color="danger" />
          </Touchable>
        </View>
      }
    >
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 120 }}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={() => title !== note.title && patch({ title })}
          placeholder={t('notes.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          style={{
            fontSize: 23,
            lineHeight: 34,
            color: colors.text,
            textAlign: direction === 'rtl' ? 'right' : 'left',
          }}
          accessibilityLabel={t('notes.titlePlaceholder')}
        />

        <TextInput
          value={body}
          onChangeText={setBody}
          onBlur={() => body !== note.body && patch({ body })}
          placeholder={t('notes.bodyPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          style={{
            fontSize: 17,
            lineHeight: 26,
            minHeight: 120,
            color: colors.text,
            textAlign: direction === 'rtl' ? 'right' : 'left',
            textAlignVertical: 'top',
          }}
          accessibilityLabel={t('notes.bodyPlaceholder')}
        />

        {/* Checklist */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('notes.checklist')}
          </Text>
          {note.checklist.map((item) => (
            <View key={item.id} style={[row(direction), { alignItems: 'center', gap: space.sm }]}>
              <Touchable
                onPress={() => toggleItem(item)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.done }}
                accessibilityLabel={item.text}
                hitSlop={10}
                style={{ minWidth: 28, minHeight: 28, justifyContent: 'center' }}
              >
                <Icon
                  name={item.done ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={22}
                  color={item.done ? 'accent' : 'textTertiary'}
                />
              </Touchable>
              <Text
                variant="body"
                style={{
                  flex: 1,
                  ...(item.done
                    ? { color: colors.textTertiary, textDecorationLine: 'line-through' }
                    : {}),
                }}
              >
                {item.text}
              </Text>
              <Touchable
                onPress={() => removeItem(item)}
                accessibilityLabel={t('common.remove')}
                hitSlop={10}
              >
                <Icon name="close" size={18} color="textTertiary" />
              </Touchable>
            </View>
          ))}

          <View style={[row(direction), { alignItems: 'center', gap: space.sm }]}>
            <Icon name="plus" size={20} color="textTertiary" />
            <TextInput
              value={newItem}
              onChangeText={setNewItem}
              onSubmitEditing={addChecklistItem}
              placeholder={t('notes.addItem')}
              placeholderTextColor={colors.textTertiary}
              returnKeyType="done"
              style={{
                flex: 1,
                fontSize: 17,
                color: colors.text,
                minHeight: 44,
                textAlign: direction === 'rtl' ? 'right' : 'left',
              }}
              accessibilityLabel={t('notes.addItem')}
            />
          </View>
        </View>

        {/* Media */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('context.photo')}
          </Text>
          <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap', alignItems: 'center' }]}>
            {note.media
              .filter((item) => item.kind === 'image')
              .map((ref) => (
                <Touchable
                  key={ref.id}
                  onPress={() => {
                    deleteMedia(ref);
                    patch({ media: note.media.filter((item) => item.id !== ref.id) });
                  }}
                  accessibilityLabel={t('common.remove')}
                >
                  <Image
                    source={{ uri: ref.uri }}
                    style={{ width: 80, height: 80, borderRadius: radius.md }}
                    contentFit="cover"
                  />
                </Touchable>
              ))}
            <Touchable
              onPress={addPhoto}
              accessibilityLabel={t('context.photo')}
              style={{
                width: 80,
                height: 80,
                borderRadius: radius.md,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="image-plus" size={22} color="textSecondary" />
            </Touchable>
          </View>

          <VoiceClipRecorder
            clip={note.media.find((item) => item.kind === 'audio')}
            onChange={(clip) =>
              patch({
                media: [
                  ...note.media.filter((item) => item.kind !== 'audio'),
                  ...(clip ? [clip] : []),
                ],
              })
            }
          />
        </View>

        {/* Reminders attached to this note */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('notes.linkedReminder')}
          </Text>
          {linkedReminders.map((reminder) => (
            <Touchable
              key={reminder.id}
              onPress={() =>
                router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } })
              }
              accessibilityLabel={reminder.title}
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
              <Icon name="bell-outline" size={18} color="accent" />
              <Text variant="body" style={{ flex: 1 }}>
                {reminder.title}
              </Text>
              <Text variant="caption" color="textTertiary">
                {reminder.dueAt
                  ? `${dayLabel(new Date(reminder.dueAt))} · ${time(new Date(reminder.dueAt))}`
                  : t('detail.someday')}
              </Text>
            </Touchable>
          ))}
          <Button
            label={t('notes.remindMe')}
            variant="secondary"
            icon="bell-plus-outline"
            onPress={() => setRemindSheet(true)}
          />
        </View>

        {note.tags.length > 0 ? (
          <View style={[row(direction), { gap: space.xs, flexWrap: 'wrap' }]}>
            {note.tags.map((tagId) => {
              const tag = state.tags.find((item) => item.id === tagId);
              return tag ? <Chip key={tagId} small icon="tag-outline" label={tag.name} /> : null;
            })}
          </View>
        ) : null}
      </ScrollView>

      <DateTimeSheet
        visible={remindSheet}
        onClose={() => setRemindSheet(false)}
        value={{ date: undefined, isAllDay: false }}
        onChange={(value) => createReminderFromNote(value.date, value.isAllDay)}
      />
    </Screen>
  );
}
