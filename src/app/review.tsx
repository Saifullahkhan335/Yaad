import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@/components/primitives/banner';
import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Icon } from '@/components/primitives/icon';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { ContextSheet } from '@/components/sheets/context-sheet';
import { DateTimeSheet } from '@/components/sheets/datetime-sheet';
import { RecurrenceSheet } from '@/components/sheets/recurrence-sheet';
import { clearCaptureDraft, takeCaptureDraft } from '@/core/capture/draft';
import { createNote, createReminder, emptyContext } from '@/core/models/defaults';
import type { FollowUpRule, Priority, ReminderContext, RepeatRule } from '@/core/models/types';
import { describeRecurrence } from '@/core/parse/recurrence';
import { isUrduScript, toRoman, toScript } from '@/core/search/transliterate';
import { useActions, useSettings } from '@/core/store';
import { isUrduReadbackAvailable, speak, stopSpeaking } from '@/core/speech/tts';
import { withMinutesFromMidnight } from '@/core/util/time';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

export default function ReviewScreen() {
  const { t, n, direction } = useI18n();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const actions = useActions();
  const { dayLabel, time } = useFormatters();

  const draft = useMemo(() => takeCaptureDraft(), []);
  const capture = draft?.capture;

  const [title, setTitle] = useState(capture?.title ?? '');
  const [type, setType] = useState<'reminder' | 'note'>(capture?.type ?? 'reminder');
  const [dueAt, setDueAt] = useState<Date | undefined>(
    capture?.dueAt ? new Date(capture.dueAt) : undefined,
  );
  const [isAllDay, setIsAllDay] = useState(capture?.isAllDay ?? false);
  const [repeatRule, setRepeatRule] = useState<RepeatRule | undefined>(capture?.repeatRule);
  const [followUp, setFollowUp] = useState<FollowUpRule | undefined>(undefined);
  const [priority, setPriority] = useState<Priority>(capture?.priority ?? 'medium');
  const [context, setContext] = useState<ReminderContext>(() => ({
    ...emptyContext(),
    ...(capture?.person ? { person: { name: capture.person } } : {}),
    ...(capture?.place ? { place: { name: capture.place } } : {}),
    ...(capture?.body ? { note: capture.body } : {}),
    ...(draft?.audioClip ? { voiceClipRef: draft.audioClip } : {}),
  }));
  const [tags, setTags] = useState<string[]>([]);

  const [showScript, setShowScript] = useState(settings.transliteration === 'script');
  const [showTranscript, setShowTranscript] = useState(false);
  const [ambiguityResolved, setAmbiguityResolved] = useState(false);
  const [readbackAvailable, setReadbackAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const [dateSheet, setDateSheet] = useState(false);
  const [repeatSheet, setRepeatSheet] = useState(false);
  const [contextSheet, setContextSheet] = useState(false);

  useEffect(() => {
    void isUrduReadbackAvailable().then(setReadbackAvailable);
    return () => stopSpeaking();
  }, []);

  // Nothing to review (deep link, or a reload) — go back rather than show a
  // blank card.
  useEffect(() => {
    if (!capture) router.replace('/');
  }, [capture]);
  if (!capture) return null;

  const ambiguity = capture.timeAmbiguity;
  const needsTime = capture.needsReview.includes('dueAt') && !ambiguityResolved;
  const needsTitle = capture.needsReview.includes('title');
  const needsType = capture.needsReview.includes('type');
  const flaggedCount = [needsTime, needsTitle, needsType].filter(Boolean).length;

  /** The title as it will be stored — whichever script the user is looking at. */
  const displayTitle = showScript ? toScript(title) : toRoman(title);
  const canToggleScript = isUrduScript(title) || capture.language !== 'en';

  const applyMeridiem = (half: 'am' | 'pm') => {
    if (!ambiguity) return;
    const base = dueAt ?? new Date();
    const hour24 =
      half === 'pm'
        ? ambiguity.hour12 === 12
          ? 12
          : ambiguity.hour12 + 12
        : ambiguity.hour12 === 12
          ? 0
          : ambiguity.hour12;
    setDueAt(withMinutesFromMidnight(base, hour24 * 60 + ambiguity.minute));
    setIsAllDay(false);
    setAmbiguityResolved(true);
  };

  const save = async () => {
    const finalTitle = (canToggleScript ? displayTitle : title).trim();
    if (!finalTitle) return;

    if (type === 'note') {
      await actions.saveNote(
        createNote({
          title: finalTitle,
          body: context.note ?? '',
          media: [...context.photoRefs, ...(context.voiceClipRef ? [context.voiceClipRef] : [])],
          tags,
          language: capture.language,
          createdVia: 'voice',
          transcript: capture.transcript,
        }),
      );
    } else {
      await actions.saveReminder(
        createReminder({
          title: finalTitle,
          dueAt: dueAt?.toISOString(),
          isAllDay,
          repeatRule,
          followUp: followUp ?? (repeatRule ? undefined : settings.defaultFollowUp),
          priority,
          context,
          tags,
          language: capture.language,
          createdVia: 'voice',
          transcript: capture.transcript,
          confidence: {
            title: capture.confidence.title,
            dueAt: capture.confidence.dueAt,
            repeatRule: capture.confidence.repeatRule,
            person: capture.confidence.person,
            place: capture.confidence.place,
            priority: capture.confidence.priority,
            type: capture.confidence.type,
          },
        }),
      );
    }

    clearCaptureDraft();
    router.dismissTo('/');
  };

  const whenLabel = dueAt
    ? isAllDay
      ? dayLabel(dueAt)
      : `${dayLabel(dueAt)} · ${time(dueAt)}`
    : t('detail.someday');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View
        style={[
          row(direction),
          { alignItems: 'center', justifyContent: 'space-between', padding: space.lg },
        ]}
      >
        <Touchable
          onPress={() => {
            clearCaptureDraft();
            router.back();
          }}
          accessibilityLabel={t('common.cancel')}
          hitSlop={12}
        >
          <Icon name="close" size={26} color="text" />
        </Touchable>
        <Text variant="heading" display>
          {t('review.title')}
        </Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 140 }}>
        {flaggedCount > 0 ? (
          <Banner
            tone="warning"
            icon="hand-wave-outline"
            title={
              flaggedCount === 1
                ? t('review.lowConfidenceBanner')
                : t('review.lowConfidenceBannerPlural', { count: n(flaggedCount) })
            }
            body={t('review.subtitle')}
          />
        ) : null}

        {/* The card assembles field by field — the signature moment. */}
        <Animated.View
          entering={FadeInDown.duration(240)}
          style={{
            backgroundColor: colors.surface,
            borderRadius: radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            padding: space.lg,
            gap: space.lg,
          }}
        >
          <Field
            label={t('review.titleLabel')}
            flagged={needsTitle}
            index={0}
            right={
              canToggleScript ? (
                <Chip
                  small
                  tone="outline"
                  label={showScript ? t('review.toRoman') : t('review.toScript')}
                  onPress={() => setShowScript((current) => !current)}
                />
              ) : undefined
            }
          >
            <TextInput
              value={canToggleScript ? displayTitle : title}
              onChangeText={setTitle}
              placeholder={t('notes.titlePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              style={{
                fontSize: 21,
                lineHeight: isUrduScript(displayTitle) ? 38 : 29,
                color: colors.text,
                textAlign: isUrduScript(displayTitle) ? 'right' : 'left',
                paddingVertical: space.xs,
              }}
              accessibilityLabel={t('review.titleLabel')}
            />
          </Field>

          {type === 'reminder' ? (
            <>
              <Field label={t('review.whenLabel')} flagged={needsTime} index={1}>
                {ambiguity && !ambiguityResolved ? (
                  <View style={{ gap: space.sm }}>
                    <Text variant="caption" color="textSecondary">
                      {t('review.ambiguousTimeBody', {
                        time: `${n(ambiguity.hour12)}:${String(ambiguity.minute).padStart(2, '0')}`,
                      })}
                    </Text>
                    <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
                      <Chip
                        label={t('review.am', {
                          time: `${n(ambiguity.hour12)}:${String(ambiguity.minute).padStart(2, '0')}`,
                        })}
                        tone="outline"
                        onPress={() => applyMeridiem('am')}
                      />
                      <Chip
                        label={t('review.pm', {
                          time: `${n(ambiguity.hour12)}:${String(ambiguity.minute).padStart(2, '0')}`,
                        })}
                        tone="outline"
                        onPress={() => applyMeridiem('pm')}
                      />
                    </View>
                  </View>
                ) : !dueAt ? (
                  <View style={{ gap: space.sm }}>
                    <Text variant="caption" color="textSecondary">
                      {t('review.noTimeFoundBody')}
                    </Text>
                    <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
                      <Chip
                        label={t('review.pickTime')}
                        tone="accent"
                        onPress={() => setDateSheet(true)}
                      />
                      <Chip
                        label={t('review.keepSomeday')}
                        tone="outline"
                        onPress={() => setAmbiguityResolved(true)}
                      />
                    </View>
                  </View>
                ) : (
                  <Touchable onPress={() => setDateSheet(true)} accessibilityLabel={whenLabel}>
                    <Text variant="bodyStrong">{whenLabel}</Text>
                  </Touchable>
                )}
              </Field>

              <Field label={t('review.repeatLabel')} index={2}>
                <Touchable
                  onPress={() => setRepeatSheet(true)}
                  accessibilityLabel={t('review.repeatLabel')}
                >
                  <Text variant="bodyStrong" color={repeatRule ? 'text' : 'textTertiary'}>
                    {repeatRule
                      ? describeRecurrence(repeatRule, {
                          t,
                          n,
                          direction,
                          isRTL: direction === 'rtl',
                          language: settings.uiLanguage,
                        })
                      : t('repeat.never')}
                  </Text>
                </Touchable>
              </Field>
            </>
          ) : null}

          <Field label={t('review.contextLabel')} index={3}>
            <Touchable
              onPress={() => setContextSheet(true)}
              accessibilityLabel={t('context.title')}
            >
              <View
                style={[row(direction), { gap: space.xs, flexWrap: 'wrap', alignItems: 'center' }]}
              >
                {context.person ? (
                  <Chip small icon="account-outline" label={context.person.name} />
                ) : null}
                {context.place ? (
                  <Chip small icon="map-marker-outline" label={context.place.name} />
                ) : null}
                {context.note ? <Chip small icon="text-short" /> : null}
                {context.photoRefs.length > 0 ? <Chip small icon="image-outline" /> : null}
                {context.voiceClipRef ? <Chip small icon="waveform" /> : null}
                {priority !== 'medium' ? (
                  <Chip small icon="flag-outline" label={t(`priority.${priority}`)} />
                ) : null}
                <Chip small tone="outline" icon="plus" label={t('detail.addContext')} />
              </View>
            </Touchable>
          </Field>
        </Animated.View>

        {/* What you actually said, kept one tap away. */}
        <View style={{ gap: space.sm }}>
          <Touchable
            onPress={() => setShowTranscript((current) => !current)}
            accessibilityLabel={t('review.showOriginal')}
            style={[row(direction), { alignItems: 'center', gap: space.sm }]}
          >
            <Icon
              name={showTranscript ? 'chevron-down' : 'chevron-right'}
              size={18}
              color="textSecondary"
              directional={!showTranscript}
            />
            <Text variant="label" color="textSecondary">
              {showTranscript ? t('review.hideOriginal') : t('review.showOriginal')}
            </Text>
          </Touchable>

          {showTranscript ? (
            <View
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.md,
                padding: space.md,
                gap: space.sm,
              }}
            >
              <Text variant="body" color="textSecondary">
                {capture.transcript}
              </Text>
              <View
                style={[row(direction), { gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }]}
              >
                <Chip
                  small
                  tone="outline"
                  label={t(`language.${capture.language}`)}
                  icon="translate"
                />
                <Chip
                  small
                  tone="outline"
                  label={capture.engine === 'llm' ? 'cloud' : 'on-device'}
                  icon={capture.engine === 'llm' ? 'cloud-outline' : 'cellphone'}
                />
              </View>
            </View>
          ) : null}

          {readbackAvailable && settings.urduReadback ? (
            <Touchable
              onPress={() => {
                if (speaking) {
                  stopSpeaking();
                  setSpeaking(false);
                  return;
                }
                setSpeaking(true);
                void speak(showScript ? toScript(title) : title, {
                  language: 'ur',
                  onDone: () => setSpeaking(false),
                  onError: () => setSpeaking(false),
                });
              }}
              accessibilityLabel={t('review.readAloud')}
              style={[row(direction), { alignItems: 'center', gap: space.sm }]}
            >
              <Icon
                name={speaking ? 'stop-circle-outline' : 'volume-high'}
                size={20}
                color="accent"
              />
              <Text variant="label" color="accent">
                {speaking ? t('review.stopReading') : t('review.readAloud')}
              </Text>
            </Touchable>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: space.lg,
          paddingBottom: insets.bottom + space.lg,
          backgroundColor: colors.bg,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          gap: space.sm,
        }}
      >
        <Button
          label={type === 'reminder' ? t('review.saveReminder') : t('review.saveNote')}
          full
          disabled={!title.trim()}
          onPress={save}
        />
        <Touchable
          onPress={() => setType(type === 'reminder' ? 'note' : 'reminder')}
          accessibilityLabel={
            type === 'reminder' ? t('review.switchToNote') : t('review.switchToReminder')
          }
          style={{ alignItems: 'center', paddingVertical: space.sm }}
        >
          <Text variant="label" color={needsType ? 'warning' : 'textSecondary'}>
            {type === 'reminder' ? t('review.switchToNote') : t('review.switchToReminder')}
          </Text>
        </Touchable>
      </View>

      <DateTimeSheet
        visible={dateSheet}
        onClose={() => setDateSheet(false)}
        value={{ date: dueAt, isAllDay }}
        onChange={(value) => {
          setDueAt(value.date);
          setIsAllDay(value.isAllDay);
          setAmbiguityResolved(true);
        }}
      />
      <RecurrenceSheet
        visible={repeatSheet}
        onClose={() => setRepeatSheet(false)}
        rule={repeatRule}
        followUp={followUp}
        dueAt={dueAt?.toISOString()}
        onChange={(rule, nextFollowUp) => {
          setRepeatRule(rule);
          setFollowUp(nextFollowUp);
        }}
      />
      <ContextSheet
        visible={contextSheet}
        onClose={() => setContextSheet(false)}
        context={context}
        priority={priority}
        tags={tags}
        onApply={(next) => {
          setContext(next.context);
          setPriority(next.priority);
          setTags(next.tags);
        }}
      />
    </View>
  );
}

/** One row of the review card; flagged fields get a visible "check this" marker. */
function Field({
  label,
  children,
  flagged = false,
  right,
  index,
}: {
  label: string;
  children: React.ReactNode;
  flagged?: boolean;
  right?: React.ReactNode;
  index: number;
}) {
  const { t, direction } = useI18n();
  const colors = useColors();

  return (
    <Animated.View
      entering={FadeInDown.delay(80 + index * 60).duration(220)}
      style={{ gap: space.xs }}
    >
      <View style={[row(direction), { alignItems: 'center', gap: space.sm }]}>
        <Text
          variant="micro"
          color="textTertiary"
          style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}
        >
          {label}
        </Text>
        {flagged ? (
          <View
            style={{
              backgroundColor: colors.warningSoft,
              paddingHorizontal: space.sm,
              paddingVertical: 1,
              borderRadius: radius.pill,
            }}
          >
            <Text variant="micro" style={{ color: colors.warning }}>
              {t('review.checkThis')}
            </Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {children}
    </Animated.View>
  );
}
