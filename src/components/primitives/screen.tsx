import { router } from 'expo-router';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/core/store';
import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Banner } from './banner';
import { Icon } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

/** Space kept clear at the bottom of scroll views so the tab bar never covers content. */
export const TAB_BAR_CLEARANCE = 108;

export type ScreenProps = {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Search and settings live in the top bar of every tab screen. */
  showTopBarActions?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Screens that scroll manage their own padding. */
  padded?: boolean;
};

export function Screen({
  title,
  subtitle,
  children,
  showTopBarActions = false,
  onBack,
  right,
  style,
  padded = false,
}: ScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, direction } = useI18n();
  const { state } = useStore();

  const offline = state.sync.status === 'offline';

  return (
    <View style={[{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }, style]}>
      {(title || showTopBarActions || onBack) && (
        <View
          style={[
            row(direction),
            {
              alignItems: 'center',
              gap: space.md,
              paddingHorizontal: space.lg,
              paddingTop: space.sm,
              paddingBottom: space.md,
            },
          ]}
        >
          {onBack ? (
            <Touchable onPress={onBack} accessibilityLabel={t('common.back')} hitSlop={12}>
              <Icon name="chevron-left" size={28} color="text" directional />
            </Touchable>
          ) : null}

          <View style={{ flex: 1 }}>
            {title ? (
              <Text variant="display" display>
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text variant="caption" color="textSecondary">
                {subtitle}
              </Text>
            ) : null}
          </View>

          {right}

          {showTopBarActions ? (
            <View style={[row(direction), { gap: space.lg, alignItems: 'center' }]}>
              <Touchable
                onPress={() => router.push('/search')}
                accessibilityLabel={t('a11y.openSearch')}
                hitSlop={12}
              >
                <Icon name="magnify" size={24} color="text" />
              </Touchable>
              <Touchable
                onPress={() => router.push('/settings')}
                accessibilityLabel={t('a11y.openSettings')}
                hitSlop={12}
              >
                <Icon name="cog-outline" size={24} color="text" />
              </Touchable>
            </View>
          ) : null}
        </View>
      )}

      {offline ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <Banner
            title={t('sync.offlineBanner')}
            body={t('common.offlineBody')}
            tone="info"
            icon="cloud-off-outline"
          />
        </View>
      ) : null}

      <View style={[{ flex: 1 }, padded ? { paddingHorizontal: space.lg } : null]}>{children}</View>
    </View>
  );
}

/** Section label used inside Today, the reminders list and settings. */
export function SectionHeader({ label, count }: { label: string; count?: number }) {
  const { direction, n } = useI18n();
  return (
    <View
      style={[
        row(direction),
        {
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space.lg,
          paddingTop: space.xl,
          paddingBottom: space.sm,
        },
      ]}
    >
      <Text
        variant="caption"
        color="textTertiary"
        style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}
      >
        {label}
      </Text>
      {count !== undefined ? (
        <Text variant="caption" color="textTertiary">
          {n(count)}
        </Text>
      ) : null}
    </View>
  );
}
