import React from 'react';
import { ScrollView, View } from 'react-native';

import { space } from '@/design/tokens';
import { useI18n } from '@/i18n';

import { Chip } from './chip';

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  /** Shown after the label, e.g. a count. */
  badge?: string;
};

export type SegmentedProps<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Scrolls horizontally when the options do not fit. */
  scrollable?: boolean;
};

/** Filter row used by the reminders list, search scopes and the notes tags. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  scrollable = true,
}: SegmentedProps<T>) {
  const { isRTL } = useI18n();

  const content = options.map((option) => (
    <Chip
      key={option.value}
      label={option.badge ? `${option.label} · ${option.badge}` : option.label}
      selected={option.value === value}
      tone="outline"
      onPress={() => onChange(option.value)}
    />
  ));

  if (!scrollable) {
    return (
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          gap: space.sm,
          flexWrap: 'wrap',
        }}
      >
        {content}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        gap: space.sm,
        paddingHorizontal: space.lg,
      }}
    >
      {content}
    </ScrollView>
  );
}
