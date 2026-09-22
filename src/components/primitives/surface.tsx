import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';

export type SurfaceProps = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** `sunken` for grouped backgrounds, `raised` for cards that sit on top. */
  tone?: 'plain' | 'raised' | 'sunken' | 'accent';
  padded?: boolean;
  bordered?: boolean;
};

export function Surface({
  children,
  style,
  tone = 'plain',
  padded = false,
  bordered = false,
}: SurfaceProps) {
  const colors = useColors();
  const background =
    tone === 'raised'
      ? colors.surface
      : tone === 'sunken'
        ? colors.surfaceAlt
        : tone === 'accent'
          ? colors.accentSoft
          : 'transparent';

  return (
    <View
      style={[
        {
          backgroundColor: background,
          borderRadius: radius.lg,
          ...(padded ? { padding: space.lg } : {}),
          ...(bordered
            ? {
                borderWidth: 1,
                borderColor: tone === 'accent' ? colors.accentBorder : colors.border,
              }
            : {}),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
