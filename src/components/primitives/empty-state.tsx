import React from 'react';
import { View } from 'react-native';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';

import { Icon, type IconName } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export type EmptyStateProps = {
  icon?: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** `quiet` for an all-clear state, `inviting` for a first run. */
  tone?: 'quiet' | 'inviting';
};

export function EmptyState({
  icon = 'weather-night',
  title,
  body,
  actionLabel,
  onAction,
  tone = 'quiet',
}: EmptyStateProps) {
  const colors = useColors();
  return (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.xxl,
        paddingVertical: space.xxxl,
        gap: space.md,
      }}
    >
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tone === 'inviting' ? colors.accentSoft : colors.surfaceAlt,
        }}
      >
        <Icon name={icon} size={28} color={tone === 'inviting' ? 'accent' : 'textTertiary'} />
      </View>
      <Text variant="heading" center display>
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" center style={{ maxWidth: 320 }}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Touchable
          onPress={onAction}
          accessibilityLabel={actionLabel}
          style={{
            marginTop: space.sm,
            backgroundColor: colors.accent,
            paddingHorizontal: space.xl,
            paddingVertical: space.md,
            borderRadius: radius.pill,
            minHeight: 48,
            justifyContent: 'center',
          }}
        >
          <Text variant="bodyStrong" center style={{ color: colors.onAccent }}>
            {actionLabel}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
}
