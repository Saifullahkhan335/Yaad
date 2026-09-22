import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';

import { useColors } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { useI18n } from '@/i18n';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export type IconProps = {
  name: IconName;
  size?: number;
  color?: keyof Palette;
  /** Mirror horizontally in RTL — for chevrons and back arrows. */
  directional?: boolean;
};

export function Icon({ name, size = 20, color = 'textSecondary', directional = false }: IconProps) {
  const colors = useColors();
  const { isRTL } = useI18n();
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={colors[color]}
      style={directional && isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
    />
  );
}
