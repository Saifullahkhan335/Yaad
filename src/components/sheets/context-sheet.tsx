import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';

import type { MediaRef, Priority, ReminderContext, Tag } from '@/core/models/types';
import { TAG_COLORS, createTag } from '@/core/models/defaults';
import { useActions, useStore } from '@/core/store';
import { deleteMedia, persistMedia } from '@/core/util/media';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Banner } from '../primitives/banner';
import { Button } from '../primitives/button';
import { Chip } from '../primitives/chip';
import { Icon } from '../primitives/icon';
import { Sheet } from '../primitives/sheet';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';
import { VoiceClipRecorder } from './voice-clip-recorder';

export type ContextSheetProps = {
  visible: boolean;
  onClose: () => void;
  context: ReminderContext;
  priority: Priority;
  tags: string[];
  onApply: (next: { context: ReminderContext; priority: Priority; tags: string[] }) => void;
};

/** Everything you can hang off a reminder, in one panel. */
export function ContextSheet({
  visible,
  onClose,
  context,
  priority,
  tags,
  onApply,
}: ContextSheetProps) {
  const { t, direction } = useI18n();
  const colors = useColors();
  const { state } = useStore();
  const actions = useActions();

  const [draft, setDraft] = useState<ReminderContext>(context);
  const [draftPriority, setDraftPriority] = useState<Priority>(priority);
  const [draftTags, setDraftTags] = useState<string[]>(tags);
  const [newTagName, setNewTagName] = useState('');
  const [photoDenied, setPhotoDenied] = useState(false);

  // The draft is reset each time the sheet opens, so a cancelled edit is
  // genuinely discarded.
  const onShow = () => {
    setDraft(context);
    setDraftPriority(priority);
    setDraftTags(tags);
    setPhotoDenied(false);
  };

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPhotoDenied(true);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const ref = persistMedia(result.assets[0].uri, 'image');
    setDraft((current) => ({ ...current, photoRefs: [...current.photoRefs, ref] }));
  };

  const removePhoto = (ref: MediaRef) => {
    deleteMedia(ref);
    setDraft((current) => ({
      ...current,
      photoRefs: current.photoRefs.filter((item) => item.id !== ref.id),
    }));
  };

  const addTag = async () => {
    const name = newTagName.trim();
    if (!name) return;
    const existing = state.tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
    const tag: Tag =
      existing ??
      (await actions.saveTag(
        createTag({ name, color: TAG_COLORS[state.tags.length % TAG_COLORS.length] }),
      ));
    setDraftTags((current) => Array.from(new Set([...current, tag.id])));
    setNewTagName('');
  };

  const inputStyle = {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    color: colors.text,
    fontSize: 17,
    minHeight: 48,
    textAlign: direction === 'rtl' ? ('right' as const) : ('left' as const),
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={onShow}
      title={t('context.title')}
      footer={
        <Button
          label={t('common.apply')}
          full
          onPress={() => {
            onApply({ context: draft, priority: draftPriority, tags: draftTags });
            onClose();
          }}
        />
      }
    >
      <View style={{ gap: space.xl, paddingTop: space.sm }}>
        <Field label={t('context.note')} icon="text-short">
          <TextInput
            value={draft.note ?? ''}
            onChangeText={(text) => setDraft({ ...draft, note: text })}
            placeholder={t('context.notePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[inputStyle, { minHeight: 88, textAlignVertical: 'top' }]}
            accessibilityLabel={t('context.note')}
          />
        </Field>

        <Field label={t('context.place')} icon="map-marker-outline">
          <TextInput
            value={draft.place?.name ?? ''}
            onChangeText={(text) =>
              setDraft({ ...draft, place: text ? { ...draft.place, name: text } : undefined })
            }
            placeholder={t('context.placePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            style={inputStyle}
            accessibilityLabel={t('context.place')}
          />
        </Field>

        <Field label={t('context.person')} icon="account-outline">
          <TextInput
            value={draft.person?.name ?? ''}
            onChangeText={(text) =>
              setDraft({ ...draft, person: text ? { ...draft.person, name: text } : undefined })
            }
            placeholder={t('context.personPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            style={inputStyle}
            accessibilityLabel={t('context.person')}
          />
        </Field>

        <Field label={t('context.photo')} icon="image-outline">
          {photoDenied ? <Banner title={t('context.photoDenied')} tone="warning" /> : null}
          <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap', alignItems: 'center' }]}>
            {draft.photoRefs.map((ref) => (
              <Touchable
                key={ref.id}
                onPress={() => removePhoto(ref)}
                accessibilityLabel={t('common.remove')}
              >
                <Image
                  source={{ uri: ref.uri }}
                  style={{ width: 64, height: 64, borderRadius: radius.md }}
                  contentFit="cover"
                />
              </Touchable>
            ))}
            <Touchable
              onPress={pickPhoto}
              accessibilityLabel={t('context.photo')}
              style={{
                width: 64,
                height: 64,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                borderStyle: 'dashed',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="plus" size={22} color="textSecondary" />
            </Touchable>
          </View>
        </Field>

        <Field label={t('context.voiceClip')} icon="waveform">
          <VoiceClipRecorder
            clip={draft.voiceClipRef}
            onChange={(clip) => setDraft({ ...draft, voiceClipRef: clip })}
          />
        </Field>

        <Field label={t('context.priority')} icon="flag-outline">
          <View style={[row(direction), { gap: space.sm }]}>
            {(['low', 'medium', 'high'] as Priority[]).map((value) => (
              <Chip
                key={value}
                label={t(`priority.${value}`)}
                tone="outline"
                selected={draftPriority === value}
                onPress={() => setDraftPriority(value)}
              />
            ))}
          </View>
        </Field>

        <Field label={t('context.tag')} icon="tag-outline">
          <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
            {state.tags.map((tag) => (
              <Chip
                key={tag.id}
                label={tag.name}
                tone="outline"
                selected={draftTags.includes(tag.id)}
                onPress={() =>
                  setDraftTags((current) =>
                    current.includes(tag.id)
                      ? current.filter((id) => id !== tag.id)
                      : [...current, tag.id],
                  )
                }
              />
            ))}
          </View>
          <View style={[row(direction), { gap: space.sm, alignItems: 'center' }]}>
            <TextInput
              value={newTagName}
              onChangeText={setNewTagName}
              onSubmitEditing={addTag}
              placeholder={t('context.tagPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              style={[inputStyle, { flex: 1 }]}
              accessibilityLabel={t('context.tagPlaceholder')}
              returnKeyType="done"
            />
            <Button label={t('common.add')} variant="secondary" onPress={addTag} />
          </View>
        </Field>
      </View>
    </Sheet>
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ComponentProps<typeof Icon>['name'];
  children: React.ReactNode;
}) {
  const { direction } = useI18n();
  return (
    <View style={{ gap: space.sm }}>
      <View style={[row(direction), { alignItems: 'center', gap: space.sm }]}>
        <Icon name={icon} size={16} color="textTertiary" />
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
      </View>
      {children}
    </View>
  );
}
