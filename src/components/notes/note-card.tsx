import React from 'react';
import { View } from 'react-native';

import type { Note } from '@/core/models/types';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Chip } from '../primitives/chip';
import { Icon } from '../primitives/icon';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

export type NoteCardProps = {
  note: Note;
  onPress: () => void;
  onTogglePin?: () => void;
  layout?: 'grid' | 'list';
};

export function NoteCard({ note, onPress, onTogglePin, layout = 'grid' }: NoteCardProps) {
  const colors = useColors();
  const { t, direction } = useI18n();

  const snippet =
    note.body.trim() ||
    note.checklist
      .slice(0, 3)
      .map((item) => `${item.done ? '✓' : '·'} ${item.text}`)
      .join('\n');

  const doneCount = note.checklist.filter((item) => item.done).length;

  return (
    <Touchable
      onPress={onPress}
      onLongPress={onTogglePin}
      accessibilityLabel={note.title || t('notes.untitled')}
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: space.lg,
        gap: space.sm,
        flex: layout === 'grid' ? 1 : undefined,
        minHeight: layout === 'grid' ? 132 : undefined,
      }}
    >
      <View style={[row(direction), { alignItems: 'flex-start', gap: space.sm }]}>
        <Text variant="bodyStrong" display style={{ flex: 1 }} numberOfLines={2}>
          {note.title || t('notes.untitled')}
        </Text>
        {note.pinned ? <Icon name="pin" size={16} color="accent" /> : null}
      </View>

      {snippet ? (
        <Text variant="caption" color="textSecondary" numberOfLines={layout === 'grid' ? 4 : 2}>
          {snippet}
        </Text>
      ) : null}

      <View
        style={[
          row(direction),
          { gap: space.xs, alignItems: 'center', flexWrap: 'wrap', marginTop: 'auto' },
        ]}
      >
        {note.checklist.length > 0 ? (
          <Chip
            small
            tone="outline"
            icon="checkbox-marked-outline"
            label={`${doneCount}/${note.checklist.length}`}
          />
        ) : null}
        {note.media.length > 0 ? (
          <Chip
            small
            tone="outline"
            icon={note.media.some((item) => item.kind === 'audio') ? 'waveform' : 'image-outline'}
          />
        ) : null}
        {note.linkedReminderIds.length > 0 ? (
          <Chip small tone="accent" icon="bell-outline" />
        ) : null}
        {note.language !== 'en' ? (
          <Chip small tone="outline" label={t(`language.${note.language}`)} />
        ) : null}
      </View>
    </Touchable>
  );
}
