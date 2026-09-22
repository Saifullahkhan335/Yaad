import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useColors } from '@/design/theme';
import { duration, radius } from '@/design/tokens';
import { useI18n } from '@/i18n';

import { Icon } from '../primitives/icon';
import { Touchable } from '../primitives/touchable';

const SIZE = 60;

/**
 * The hero control. It breathes slowly at rest so it reads as alive without
 * demanding attention, and swells while listening.
 */
export function MicButton({
  onPress,
  listening = false,
  size = SIZE,
}: {
  onPress: () => void;
  listening?: boolean;
  size?: number;
}) {
  const colors = useColors();
  const { t } = useI18n();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (listening) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 500, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 500, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      );
    } else {
      // A slow, shallow breath at rest.
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.03, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      );
    }
  }, [listening, pulse]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  return (
    <Touchable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
        onPress();
      }}
      dimOnPress={false}
      accessibilityLabel={t(listening ? 'a11y.micButtonListening' : 'a11y.micButton')}
      accessibilityRole="button"
      hitSlop={12}
    >
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: listening ? colors.danger : colors.accent,
            shadowColor: colors.shadow,
            shadowOpacity: 0.22,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 8,
          },
          animated,
        ]}
      >
        <View>
          <Icon name={listening ? 'stop' : 'microphone'} size={size * 0.45} color="onAccent" />
        </View>
      </Animated.View>
    </Touchable>
  );
}

export { duration as micDuration, SIZE as MIC_SIZE };
