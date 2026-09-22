import React, { useState } from 'react';
import { TextInput, View } from 'react-native';

import type { FollowUpRule, Frequency, RepeatRule, Weekday } from '@/core/models/types';
import { describeRecurrence, weekdayNames } from '@/core/parse/recurrence';
import { useSettings } from '@/core/store';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Button } from '../primitives/button';
import { Chip } from '../primitives/chip';
import { Sheet } from '../primitives/sheet';
import { Text } from '../primitives/text';
import { Touchable } from '../primitives/touchable';

export type RecurrenceSheetProps = {
  visible: boolean;
  onClose: () => void;
  rule?: RepeatRule;
  followUp?: FollowUpRule;
  dueAt?: string;
  onChange: (rule: RepeatRule | undefined, followUp: FollowUpRule | undefined) => void;
};

type Preset = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';

function presetFor(rule?: RepeatRule): Preset {
  if (!rule) return 'none';
  if (rule.interval !== 1) return 'custom';
  if (rule.frequency === 'weekly' && rule.weekdays?.join(',') === '1,2,3,4,5') return 'weekdays';
  if (rule.frequency === 'weekly' && (rule.weekdays?.length ?? 0) > 1) return 'custom';
  return rule.frequency;
}

/**
 * Repeat rules and the follow-up rule in one place, with a plain-language line
 * at the bottom that says what will actually happen.
 */
export function RecurrenceSheet({
  visible,
  onClose,
  rule,
  followUp,
  dueAt,
  onChange,
}: RecurrenceSheetProps) {
  const i18n = useI18n();
  const { t, n, direction, language } = i18n;
  const colors = useColors();
  const settings = useSettings();

  const [draft, setDraft] = useState<RepeatRule | undefined>(rule);
  const [draftFollowUp, setDraftFollowUp] = useState<FollowUpRule | undefined>(followUp);
  const [preset, setPreset] = useState<Preset>(presetFor(rule));

  const [openedAt, setOpenedAt] = useState(() => Date.now());
  const onShow = () => {
    setDraft(rule);
    setDraftFollowUp(followUp);
    setPreset(presetFor(rule));
    setOpenedAt(Date.now());
  };

  const dueWeekday = (dueAt ? new Date(dueAt) : new Date(openedAt)).getDay() as Weekday;

  const choose = (next: Preset) => {
    setPreset(next);
    switch (next) {
      case 'none':
        setDraft(undefined);
        break;
      case 'weekdays':
        setDraft({ frequency: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] });
        break;
      case 'weekly':
        setDraft({ frequency: 'weekly', interval: 1, weekdays: [dueWeekday] });
        break;
      case 'custom':
        setDraft({
          frequency: draft?.frequency ?? 'weekly',
          interval: draft?.interval ?? 2,
          weekdays: draft?.weekdays,
        });
        break;
      default:
        setDraft({ frequency: next as Frequency, interval: 1 });
        break;
    }
  };

  const toggleWeekday = (day: Weekday) => {
    setDraft((current) => {
      const base: RepeatRule = current ?? { frequency: 'weekly', interval: 1, weekdays: [] };
      const days = new Set(base.weekdays ?? []);
      if (days.has(day)) days.delete(day);
      else days.add(day);
      const list = Array.from(days).sort((a, b) => a - b);
      // An empty selection is meaningless; fall back to the due date's weekday.
      return { ...base, frequency: 'weekly', weekdays: list.length ? list : [dueWeekday] };
    });
  };

  const names = weekdayNames(language);
  const units: { value: Frequency; label: string }[] = [
    { value: 'daily', label: t('repeat.unitDay') },
    { value: 'weekly', label: t('repeat.unitWeek') },
    { value: 'monthly', label: t('repeat.unitMonth') },
    { value: 'yearly', label: t('repeat.unitYear') },
  ];

  const followUpOn = Boolean(draftFollowUp && draftFollowUp.maxCount > 0);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={onShow}
      title={t('repeat.title')}
      footer={
        <Button
          label={t('common.apply')}
          full
          onPress={() => {
            onChange(draft, draftFollowUp);
            onClose();
          }}
        />
      }
    >
      <View style={{ gap: space.xl, paddingTop: space.sm }}>
        <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
          {(
            [
              ['none', t('repeat.never')],
              ['daily', t('repeat.daily')],
              ['weekdays', t('repeat.weekdays')],
              ['weekly', t('repeat.weekly')],
              ['monthly', t('repeat.monthly')],
              ['yearly', t('repeat.yearly')],
              ['custom', t('repeat.custom')],
            ] as [Preset, string][]
          ).map(([value, label]) => (
            <Chip
              key={value}
              label={label}
              tone="outline"
              selected={preset === value}
              onPress={() => choose(value)}
            />
          ))}
        </View>

        {draft && (preset === 'weekly' || preset === 'custom') && draft.frequency === 'weekly' ? (
          <View style={{ gap: space.sm }}>
            <Text variant="label" color="textSecondary">
              {t('repeat.onDays')}
            </Text>
            <View style={[row(direction), { gap: space.xs, flexWrap: 'wrap' }]}>
              {names.map((name, index) => (
                <Chip
                  key={name}
                  label={name}
                  tone="outline"
                  selected={draft.weekdays?.includes(index as Weekday) ?? false}
                  onPress={() => toggleWeekday(index as Weekday)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {draft && preset === 'custom' ? (
          <View style={{ gap: space.sm }}>
            <Text variant="label" color="textSecondary">
              {t('repeat.every')}
            </Text>
            <View
              style={[row(direction), { gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }]}
            >
              <TextInput
                value={String(draft.interval)}
                onChangeText={(text) => {
                  const parsed = Number.parseInt(text.replace(/[^0-9]/g, ''), 10);
                  setDraft({ ...draft, interval: Number.isNaN(parsed) ? 1 : Math.max(1, parsed) });
                }}
                keyboardType="number-pad"
                accessibilityLabel={t('repeat.interval')}
                style={{
                  minWidth: 64,
                  textAlign: 'center',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  paddingVertical: space.sm,
                  paddingHorizontal: space.md,
                  color: colors.text,
                  fontSize: 17,
                }}
              />
              {units.map((unit) => (
                <Chip
                  key={unit.value}
                  label={unit.label}
                  tone="outline"
                  selected={draft.frequency === unit.value}
                  onPress={() => setDraft({ ...draft, frequency: unit.value })}
                />
              ))}
            </View>
          </View>
        ) : null}

        {/* Follow-up rule */}
        <View style={{ gap: space.sm }}>
          <Text variant="label" color="textSecondary">
            {t('repeat.followUpTitle')}
          </Text>
          <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
            <Chip
              label={t('repeat.followUpOff')}
              tone="outline"
              selected={!followUpOn}
              onPress={() => setDraftFollowUp(undefined)}
            />
            {[10, 15, 30, 60].map((minutes) => (
              <Chip
                key={minutes}
                label={`${n(minutes)}m`}
                tone="outline"
                selected={followUpOn && draftFollowUp?.intervalMinutes === minutes}
                onPress={() =>
                  setDraftFollowUp({
                    intervalMinutes: minutes,
                    maxCount: draftFollowUp?.maxCount || settings.defaultFollowUp.maxCount,
                    autoRollToTomorrow: draftFollowUp?.autoRollToTomorrow ?? false,
                  })
                }
              />
            ))}
          </View>

          {followUpOn && draftFollowUp ? (
            <>
              <View
                style={[row(direction), { gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }]}
              >
                <Text variant="caption" color="textSecondary">
                  {t('repeat.followUpMax')}
                </Text>
                {[1, 2, 3, 5].map((count) => (
                  <Chip
                    key={count}
                    label={t('repeat.followUpTimes', { count: n(count) })}
                    tone="outline"
                    selected={draftFollowUp.maxCount === count}
                    onPress={() => setDraftFollowUp({ ...draftFollowUp, maxCount: count })}
                  />
                ))}
              </View>

              <Touchable
                onPress={() =>
                  setDraftFollowUp({
                    ...draftFollowUp,
                    autoRollToTomorrow: !draftFollowUp.autoRollToTomorrow,
                  })
                }
                accessibilityRole="switch"
                accessibilityState={{ checked: draftFollowUp.autoRollToTomorrow }}
                style={[
                  row(direction),
                  { gap: space.sm, alignItems: 'flex-start', paddingVertical: space.sm },
                ]}
              >
                <Chip
                  small
                  icon={
                    draftFollowUp.autoRollToTomorrow ? 'checkbox-marked' : 'checkbox-blank-outline'
                  }
                  tone={draftFollowUp.autoRollToTomorrow ? 'accent' : 'outline'}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body">{t('repeat.autoRoll')}</Text>
                  <Text variant="caption" color="textTertiary">
                    {t('repeat.autoRollHelp')}
                  </Text>
                </View>
              </Touchable>
            </>
          ) : null}
        </View>

        {/* Plain-language summary of everything above. */}
        <View
          style={{
            backgroundColor: colors.surfaceAlt,
            borderRadius: radius.md,
            padding: space.md,
            gap: space.xxs,
          }}
        >
          <Text variant="caption" color="textSecondary">
            {draft
              ? `${t('repeat.summaryPrefix')} ${describeRecurrence(draft, i18n)}`
              : t('repeat.never')}
          </Text>
          {followUpOn && draftFollowUp ? (
            <Text variant="caption" color="textSecondary">
              {t('repeat.followUpOn', {
                interval: `${n(draftFollowUp.intervalMinutes)}m`,
                count: n(draftFollowUp.maxCount),
              })}
            </Text>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}
