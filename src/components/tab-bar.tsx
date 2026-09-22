import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { useI18n } from '@/i18n';

import { MicButton } from './capture/mic-button';
import { Icon, type IconName } from './primitives/icon';
import { Text } from './primitives/text';
import { Touchable } from './primitives/touchable';

const ICONS: Record<string, { active: IconName; inactive: IconName }> = {
  index: { active: 'home-variant', inactive: 'home-variant-outline' },
  reminders: { active: 'bell', inactive: 'bell-outline' },
  notes: { active: 'note-text', inactive: 'note-text-outline' },
  calendar: { active: 'calendar', inactive: 'calendar-outline' },
};

const LABELS: Record<string, Parameters<ReturnType<typeof useI18n>['t']>[0]> = {
  index: 'tabs.today',
  reminders: 'tabs.reminders',
  notes: 'tabs.notes',
  calendar: 'tabs.calendar',
};

/**
 * Four tabs with the mic raised in the middle.
 *
 * In Urdu the tab order mirrors with the rest of the UI, but the mic stays dead
 * centre — it is the one control that must never move.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useI18n();

  const routes = state.routes.filter((route) => ICONS[route.name]);
  const ordered = isRTL ? [...routes].reverse() : routes;
  const midpoint = Math.ceil(ordered.length / 2);
  const leading = ordered.slice(0, midpoint);
  const trailing = ordered.slice(midpoint);

  const renderTab = (route: (typeof routes)[number]) => {
    const index = state.routes.findIndex((item) => item.key === route.key);
    const focused = state.index === index;
    const icon = ICONS[route.name];

    return (
      <Touchable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t(LABELS[route.name])}
        dimOnPress={false}
        onPress={() => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 }}
      >
        <Icon
          name={focused ? icon.active : icon.inactive}
          size={23}
          color={focused ? 'accent' : 'textTertiary'}
        />
        <Text variant="micro" center color={focused ? 'accent' : 'textTertiary'}>
          {t(LABELS[route.name])}
        </Text>
      </Touchable>
    );
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: space.sm,
        paddingBottom: insets.bottom > 0 ? insets.bottom : space.md,
        paddingHorizontal: space.sm,
      }}
    >
      {leading.map(renderTab)}

      <View style={{ width: 84, alignItems: 'center', marginTop: -26 }}>
        <MicButton onPress={() => router.push('/capture')} />
      </View>

      {trailing.map(renderTab)}
    </View>
  );
}
