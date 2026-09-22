import React from 'react';
import { View } from 'react-native';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Icon, type IconName } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export type BannerTone = 'info' | 'warning' | 'danger' | 'accent';

export type BannerProps = {
  title: string;
  body?: string;
  tone?: BannerTone;
  icon?: IconName;
  actionLabel?: string;
  onAction?: () => void;
};

/**
 * Inline, blame-free message with a way forward. Used for offline, permission
 * refusals, transcription outages and low-confidence parses.
 */
export function Banner({ title, body, tone = 'info', icon, actionLabel, onAction }: BannerProps) {
  const colors = useColors();
  const { direction } = useI18n();

  const palette = {
    info: { bg: colors.infoSoft, fg: colors.info, icon: 'information-outline' as IconName },
    warning: { bg: colors.warningSoft, fg: colors.warning, icon: 'alert-outline' as IconName },
    danger: { bg: colors.dangerSoft, fg: colors.danger, icon: 'alert-circle-outline' as IconName },
    accent: { bg: colors.accentSoft, fg: colors.accent, icon: 'sparkles' as IconName },
  }[tone];

  return (
    <View
      style={[
        row(direction),
        {
          gap: space.md,
          alignItems: 'flex-start',
          backgroundColor: palette.bg,
          borderRadius: radius.md,
          padding: space.md,
        },
      ]}
      accessibilityRole="alert"
    >
      <View style={{ paddingTop: 2 }}>
        <Icon
          name={icon ?? palette.icon}
          size={18}
          color={
            tone === 'info'
              ? 'info'
              : tone === 'danger'
                ? 'danger'
                : tone === 'warning'
                  ? 'warning'
                  : 'accent'
          }
        />
      </View>
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text variant="label" style={{ color: palette.fg }}>
          {title}
        </Text>
        {body ? (
          <Text variant="caption" color="textSecondary">
            {body}
          </Text>
        ) : null}
        {actionLabel && onAction ? (
          <Touchable
            onPress={onAction}
            style={{ paddingTop: space.xs }}
            accessibilityLabel={actionLabel}
          >
            <Text variant="label" style={{ color: palette.fg, textDecorationLine: 'underline' }}>
              {actionLabel}
            </Text>
          </Touchable>
        ) : null}
      </View>
    </View>
  );
}
