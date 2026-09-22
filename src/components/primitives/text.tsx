import React, { useMemo } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useColors } from '@/design/theme';
import { fontFor, lineHeightFor, textDirectionOf } from '@/design/fonts';
import { typeScale, type Palette, type TypeVariant } from '@/design/tokens';
import { useI18n } from '@/i18n';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  color?: keyof Palette;
  /** Use the Nastaliq display face for Urdu runs. */
  display?: boolean;
  /** Centre regardless of script. */
  center?: boolean;
  /** Align to the reading end instead of the start. */
  alignEnd?: boolean;
};

/**
 * The one text component in the app.
 *
 * It picks its font and alignment from the script of the string it is given,
 * not from the UI language — an Urdu title inside the English UI still reads
 * right-to-left in a proper Urdu face, and vice versa. That is what keeps mixed
 * lists legible.
 */
export function Text({
  variant = 'body',
  color = 'text',
  display = false,
  center = false,
  alignEnd = false,
  style,
  children,
  ...rest
}: TextProps) {
  const colors = useColors();
  const { direction } = useI18n();

  const computed = useMemo<TextStyle>(() => {
    const scale = typeScale[variant];
    const content = typeof children === 'string' ? children : '';
    const contentDirection = content ? textDirectionOf(content, direction) : direction;

    const textAlign: TextStyle['textAlign'] = center
      ? 'center'
      : alignEnd
        ? contentDirection === 'rtl'
          ? 'left'
          : 'right'
        : contentDirection === 'rtl'
          ? 'right'
          : 'left';

    return {
      fontSize: scale.size,
      lineHeight: lineHeightFor(content, scale.lineHeight),
      ...fontFor(content, scale.weight, display),
      color: colors[color],
      textAlign,
      writingDirection: contentDirection,
    };
  }, [variant, children, direction, center, alignEnd, colors, color, display]);

  return (
    <RNText {...rest} style={[computed, style]} allowFontScaling>
      {children}
    </RNText>
  );
}
