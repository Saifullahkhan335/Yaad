import * as Haptics from 'expo-haptics';
import React from 'react';
import { View } from 'react-native';

import type { Reminder } from '@/core/models/types';
import { describeRecurrence } from '@/core/parse/recurrence';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { borderStart, row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

import { Chip, PriorityDot } from '../primitives/chip';
import { Icon, type IconName } from '../primitives/icon';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

export type ReminderRowProps = {
  reminder: Reminder;
  onPress: () => void;
  onToggleComplete: () => void;
  /** Multi-select mode for bulk actions. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  showDate?: boolean;
};

/** Icons for whatever context the reminder carries, shown as a quiet cluster. */
function contextIcons(reminder: Reminder): { name: IconName; label: string }[] {
  const icons: { name: IconName; label: string }[] = [];
  if (reminder.context.note) icons.push({ name: 'text-short', label: 'hasNote' });
  if (reminder.context.place) icons.push({ name: 'map-marker-outline', label: 'hasPlace' });
  if (reminder.context.person) icons.push({ name: 'account-outline', label: 'hasPerson' });
  if (reminder.context.photoRefs.length > 0)
    icons.push({ name: 'image-outline', label: 'hasPhoto' });
  if (reminder.context.voiceClipRef) icons.push({ name: 'waveform', label: 'hasVoiceClip' });
  return icons;
}

const A11Y_KEYS = {
  hasNote: 'a11y.hasNote',
  hasPlace: 'a11y.hasPlace',
  hasPerson: 'a11y.hasPerson',
  hasPhoto: 'a11y.hasPhoto',
  hasVoiceClip: 'a11y.hasVoiceClip',
} as const;

export function ReminderRow({
  reminder,
  onPress,
  onToggleComplete,
  selectable = false,
  selected = false,
  onToggleSelect,
}: ReminderRowProps) {
  const colors = useColors();
  const i18n = useI18n();
  const { t, direction } = i18n;
  const { dueChip, overdueBy } = useFormatters();

  const now = new Date();
  const isDone = reminder.status === 'completed';
  const late = !isDone ? overdueBy(reminder, now) : undefined;
  const icons = contextIcons(reminder);

  const handleToggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onToggleComplete();
  };

  return (
    <Touchable
      onPress={selectable ? onToggleSelect : onPress}
      onLongPress={onToggleSelect}
      accessibilityLabel={reminder.title}
      accessibilityState={{ selected }}
      style={[
        row(direction),
        {
          alignItems: 'flex-start',
          gap: space.md,
          paddingVertical: space.md,
          paddingHorizontal: space.lg,
          backgroundColor: selected ? colors.accentSoft : 'transparent',
          borderRadius: radius.md,
          // Overdue gets a rail on the reading edge rather than a red row.
          ...(late ? borderStart(direction, 3, colors.danger) : {}),
        },
      ]}
    >
      <Touchable
        onPress={selectable ? onToggleSelect : handleToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isDone }}
        accessibilityLabel={t(isDone ? 'a11y.uncompleteCheckbox' : 'a11y.completeCheckbox', {
          title: reminder.title,
        })}
        hitSlop={12}
        style={{ paddingTop: 2, minWidth: 28, minHeight: 28, justifyContent: 'center' }}
      >
        <Icon
          name={
            selectable
              ? selected
                ? 'checkbox-marked-circle'
                : 'checkbox-blank-circle-outline'
              : isDone
                ? 'check-circle'
                : 'circle-outline'
          }
          size={24}
          color={isDone || selected ? 'accent' : 'textTertiary'}
        />
      </Touchable>

      <View style={{ flex: 1, gap: space.xs }}>
        <View style={[row(direction), { alignItems: 'center', gap: space.sm }]}>
          <Text
            variant="body"
            display
            style={{
              flexShrink: 1,
              ...(isDone ? { color: colors.textTertiary, textDecorationLine: 'line-through' } : {}),
            }}
          >
            {reminder.title}
          </Text>
          <PriorityDot priority={reminder.priority} />
        </View>

        <View style={[row(direction), { alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }]}>
          <Chip
            small
            icon={reminder.repeatRule ? 'repeat' : 'clock-outline'}
            label={dueChip(reminder, now)}
            tone={late ? 'danger' : reminder.dueAt ? 'neutral' : 'outline'}
          />

          {reminder.repeatRule ? (
            <Chip
              small
              tone="outline"
              label={describeRecurrence(reminder.repeatRule, i18n)}
              accessibilityLabel={t('a11y.repeatChip', {
                summary: describeRecurrence(reminder.repeatRule, i18n),
              })}
            />
          ) : null}

          {reminder.language !== 'en' ? (
            <Chip
              small
              tone="outline"
              label={t(`language.${reminder.language}`)}
              accessibilityLabel={t('a11y.languageChip', {
                language: t(`language.${reminder.language}`),
              })}
            />
          ) : null}

          {reminder.rolledFrom ? (
            <Chip
              small
              tone="warning"
              icon="calendar-arrow-right"
              label={t('today.rolledOver', {
                date: new Date(reminder.rolledFrom).toLocaleDateString(),
              })}
            />
          ) : null}

          {icons.length > 0 ? (
            <View style={[row(direction), { gap: space.xs, alignItems: 'center' }]}>
              {icons.map((item) => (
                <View
                  key={item.name}
                  accessible
                  accessibilityLabel={t(A11Y_KEYS[item.label as keyof typeof A11Y_KEYS])}
                >
                  <Icon name={item.name} size={14} color="textTertiary" />
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {late ? (
          <Text variant="micro" style={{ color: colors.danger }}>
            {late}
          </Text>
        ) : null}
      </View>
    </Touchable>
  );
}
