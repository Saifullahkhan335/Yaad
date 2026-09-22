import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Icon, type IconName } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export type ChipTone = 'neutral' | 'accent' | 'danger' | 'warning' | 'success' | 'outline';

export type ChipProps = {
  label?: string;
  icon?: IconName;
  tone?: ChipTone;
  onPress?: () => void;
  selected?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Compact form used inside dense rows. */
  small?: boolean;
};

/**
 * The single chip component behind time, repeat, language, tag and filter
 * chips. One shape everywhere means the eye learns it once.
 */
export function Chip({
  label,
  icon,
  tone = 'neutral',
  onPress,
  selected = false,
  accessibilityLabel,
  style,
  small = false,
}: ChipProps) {
  const colors = useColors();
  const { direction } = useI18n();

  const palette = (() => {
    if (selected) return { bg: colors.accent, fg: colors.onAccent, border: colors.accent };
    switch (tone) {
      case 'accent':
        return { bg: colors.accentSoft, fg: colors.accent, border: colors.accentBorder };
      case 'danger':
        return { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft };
      case 'warning':
        return { bg: colors.warningSoft, fg: colors.warning, border: colors.warningSoft };
      case 'success':
        return { bg: colors.successSoft, fg: colors.success, border: colors.successSoft };
      case 'outline':
        return { bg: 'transparent', fg: colors.textSecondary, border: colors.border };
      default:
        return { bg: colors.surfaceAlt, fg: colors.textSecondary, border: colors.surfaceAlt };
    }
  })();

  const content = (
    <View
      style={[
        row(direction),
        {
          alignItems: 'center',
          gap: space.xs,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: 1,
          borderRadius: radius.pill,
          paddingHorizontal: small ? space.sm : space.md,
          paddingVertical: small ? 3 : space.xs + 1,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={small ? 13 : 15} color="text" /> : null}
      {label ? (
        <Text variant={small ? 'micro' : 'caption'} style={{ color: palette.fg }}>
          {label}
        </Text>
      ) : null}
    </View>
  );

  // Colour is carried by an icon or label, never alone, so the chip still reads
  // with colour vision differences or in high-contrast mode.
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel ?? label}>
        {content}
      </View>
    );
  }

  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      hitSlop={10}
    >
      {content}
    </Touchable>
  );
}

/** A filled dot that carries priority, always paired with a text label nearby. */
export function PriorityDot({ priority }: { priority: 'low' | 'medium' | 'high' }) {
  const colors = useColors();
  if (priority === 'low') return null;
  return (
    <View
      style={{
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: priority === 'high' ? colors.danger : colors.warning,
      }}
    />
  );
}
