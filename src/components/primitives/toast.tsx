import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActions, useStore } from '@/core/store';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Text } from './text';
import { Touchable } from './touchable';

/** Message keys the store raises, mapped to real copy at render time. */
const MESSAGES: Record<string, Parameters<ReturnType<typeof useI18n>['t']>[0]> = {
  deleted: 'reminders.deleted',
  noteDeleted: 'notes.deleted',
  completed: 'reminders.completed',
};

/**
 * Undo instead of "are you sure?". The toast sits above the tab bar so it never
 * covers the mic.
 */
export function ToastHost() {
  const { state } = useStore();
  const { dismissToast } = useActions();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, direction } = useI18n();

  const toast = state.toast;
  if (!toast) return null;

  const messageKey = MESSAGES[toast.message];
  const message = messageKey ? t(messageKey) : toast.message;

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(150)}
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: space.lg,
        right: space.lg,
        bottom: insets.bottom + 92,
      }}
    >
      <View
        style={[
          row(direction),
          {
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.md,
            backgroundColor: colors.text,
            borderRadius: radius.md,
            paddingVertical: space.md,
            paddingHorizontal: space.lg,
          },
        ]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Text variant="label" style={{ color: colors.bg, flex: 1 }}>
          {message}
        </Text>
        {toast.onUndo ? (
          <Touchable
            onPress={() => {
              toast.onUndo?.();
              dismissToast();
            }}
            accessibilityLabel={t('common.undo')}
            hitSlop={12}
          >
            <Text variant="bodyStrong" style={{ color: colors.accent }}>
              {t('common.undo')}
            </Text>
          </Touchable>
        ) : null}
      </View>
    </Animated.View>
  );
}
