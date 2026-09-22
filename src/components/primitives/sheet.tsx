import React from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Icon } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** Pins a primary action to the bottom, above the safe area. */
  footer?: React.ReactNode;
  /**
   * Fired when the sheet has appeared. Sheets seed their drafts here rather
   * than in an effect, which keeps render pure and means a cancelled edit is
   * genuinely discarded on the next open.
   */
  onShow?: () => void;
};

/** Bottom sheet used by every panel: context, repeat, snooze, date pickers. */
export function Sheet({ visible, onClose, title, children, footer, onShow }: SheetProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, direction } = useI18n();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onShow={onShow}
    >
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(150)}
        style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('common.close')} />
        <Animated.View
          entering={SlideInDown.duration(250)}
          exiting={SlideOutDown.duration(200)}
          style={{
            backgroundColor: colors.bg,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            maxHeight: '88%',
            paddingBottom: insets.bottom + space.md,
          }}
        >
          <View style={{ alignItems: 'center', paddingTop: space.sm }}>
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.borderStrong,
              }}
            />
          </View>

          {title ? (
            <View
              style={[
                row(direction),
                {
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: space.lg,
                  paddingTop: space.md,
                  paddingBottom: space.sm,
                },
              ]}
            >
              <Text variant="heading" display>
                {title}
              </Text>
              <Touchable onPress={onClose} accessibilityLabel={t('common.close')} hitSlop={12}>
                <Icon name="close" size={22} color="textSecondary" />
              </Touchable>
            </View>
          ) : null}

          <ScrollView
            contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>

          {footer ? (
            <View
              style={{
                paddingHorizontal: space.lg,
                paddingTop: space.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
