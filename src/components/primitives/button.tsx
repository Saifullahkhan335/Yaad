import React from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Icon, type IconName } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  busy = false,
  full = false,
  style,
}: ButtonProps) {
  const colors = useColors();
  const { direction } = useI18n();

  const palette = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    secondary: { bg: colors.surfaceAlt, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.accent, border: 'transparent' },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft },
  }[variant];

  return (
    <Touchable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={[
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderRadius: radius.pill,
          minHeight: 48,
          paddingHorizontal: space.xl,
          justifyContent: 'center',
          opacity: disabled ? 0.45 : 1,
          alignSelf: full ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      <View
        style={[row(direction), { alignItems: 'center', justifyContent: 'center', gap: space.sm }]}
      >
        {busy ? <ActivityIndicator size="small" color={palette.fg} /> : null}
        {!busy && icon ? <Icon name={icon} size={18} color="text" /> : null}
        <Text variant="bodyStrong" center style={{ color: palette.fg }}>
          {label}
        </Text>
      </View>
    </Touchable>
  );
}
