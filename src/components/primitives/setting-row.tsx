import React from 'react';
import { Switch, View } from 'react-native';

import { useColors } from '@/design/theme';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Icon } from './icon';
import { Text } from './text';
import { Touchable } from './touchable';

export function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.xs, paddingTop: space.xl }}>
      <Text
        variant="caption"
        color="textTertiary"
        style={{ textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: space.lg }}
      >
        {title}
      </Text>
      <View style={{ paddingHorizontal: space.lg }}>{children}</View>
    </View>
  );
}

export type SettingRowProps = {
  label: string;
  help?: string;
  value?: string;
  onPress?: () => void;
  toggle?: { value: boolean; onChange: (value: boolean) => void };
  children?: React.ReactNode;
};

export function SettingRow({ label, help, value, onPress, toggle, children }: SettingRowProps) {
  const { direction } = useI18n();
  const colors = useColors();

  const body = (
    <View style={{ gap: space.xs, paddingVertical: space.md }}>
      <View style={[row(direction), { alignItems: 'center', gap: space.md, minHeight: 28 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body">{label}</Text>
          {help ? (
            <Text variant="caption" color="textTertiary">
              {help}
            </Text>
          ) : null}
        </View>

        {toggle ? (
          <Switch
            value={toggle.value}
            onValueChange={toggle.onChange}
            accessibilityLabel={label}
            trackColor={{ true: colors.accent, false: colors.borderStrong }}
            thumbColor={colors.surface}
          />
        ) : value ? (
          <View style={[row(direction), { alignItems: 'center', gap: space.xs }]}>
            <Text variant="body" color="textSecondary">
              {value}
            </Text>
            {onPress ? (
              <Icon name="chevron-right" size={18} color="textTertiary" directional />
            ) : null}
          </View>
        ) : onPress ? (
          <Icon name="chevron-right" size={18} color="textTertiary" directional />
        ) : null}
      </View>
      {children}
    </View>
  );

  if (!onPress) return body;
  return (
    <Touchable onPress={onPress} accessibilityLabel={label}>
      {body}
    </Touchable>
  );
}
