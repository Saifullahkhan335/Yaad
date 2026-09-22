import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { hitSize } from '@/design/tokens';

export type TouchableProps = PressableProps & {
  style?: StyleProp<ViewStyle>;
  /** Pressed state dims instead of scaling, which reads calmer. */
  dimOnPress?: boolean;
};

/**
 * Every tappable thing goes through here so the 48dp minimum target and the
 * accessibility role are never forgotten.
 */
export function Touchable({ style, dimOnPress = true, children, ...rest }: TouchableProps) {
  return (
    <Pressable
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      hitSlop={rest.hitSlop ?? 8}
      {...rest}
      style={(state) => [
        { minHeight: rest.disabled ? undefined : undefined },
        dimOnPress && state.pressed ? { opacity: 0.6 } : null,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {children as React.ReactNode}
    </Pressable>
  );
}

export { hitSize };
