import React, { useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useColors } from '@/design/theme';
import { duration, radius, space } from '@/design/tokens';

/** A gently breathing placeholder — never a spinner. */
export function Skeleton({
  height = 16,
  width = '100%',
  style,
}: {
  height?: number;
  width?: ViewStyle['width'];
  style?: ViewStyle;
}) {
  const colors = useColors();
  const progress = useSharedValue(0.5);

  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [progress]);

  const animated = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Animated.View
      style={[
        { height, width, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
        animated,
        style,
      ]}
    />
  );
}

/** The shape of a reminder row, used while the first read is in flight. */
export function ReminderRowSkeleton() {
  return (
    <View style={{ paddingVertical: space.md, paddingHorizontal: space.lg, gap: space.sm }}>
      <Skeleton height={18} width="70%" />
      <Skeleton height={13} width="40%" />
    </View>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ gap: space.xs, paddingTop: space.md }} accessibilityLabel="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <ReminderRowSkeleton key={index} />
      ))}
    </View>
  );
}

export { duration };
