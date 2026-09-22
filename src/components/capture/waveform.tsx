import React, { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { useI18n } from '@/i18n';

const BAR_COUNT = 21;

/**
 * Live level meter.
 *
 * Bars are laid out symmetrically around the centre so the shape reads the same
 * whichever direction the UI runs — the waveform never needs mirroring.
 */
export function Waveform({ level, active }: { level: number; active: boolean }) {
  const colors = useColors();
  const { t } = useI18n();

  // A fixed profile so the bars have a natural envelope rather than a flat block.
  const profile = useMemo(
    () =>
      Array.from({ length: BAR_COUNT }, (_, index) => {
        const distance = Math.abs(index - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
        return 0.35 + 0.65 * Math.cos((distance * Math.PI) / 2);
      }),
    [],
  );

  return (
    <View
      accessible
      accessibilityLabel={t('a11y.waveform')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        height: 96,
      }}
    >
      {profile.map((weight, index) => (
        <Bar
          key={index}
          weight={weight}
          level={level}
          active={active}
          index={index}
          color={colors.accent}
        />
      ))}
    </View>
  );
}

function Bar({
  weight,
  level,
  active,
  index,
  color,
}: {
  weight: number;
  level: number;
  active: boolean;
  index: number;
  color: string;
}) {
  const height = useSharedValue(6);

  useEffect(() => {
    // A small per-bar offset keeps the shape from pumping as one solid block.
    const jitter = 0.75 + 0.25 * Math.sin(index * 1.7 + level * 8);
    const target = active ? 6 + level * 78 * weight * jitter : 6;
    height.value = withTiming(Math.max(6, target), { duration: 110 });
  }, [level, active, weight, index, height]);

  const animated = useAnimatedStyle(() => ({ height: height.value }));

  return (
    <Animated.View
      style={[
        { width: 4, borderRadius: radius.pill, backgroundColor: color, opacity: active ? 1 : 0.35 },
        animated,
      ]}
    />
  );
}
