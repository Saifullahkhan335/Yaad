import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MicButton } from '@/components/capture/mic-button';
import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Icon, type IconName } from '@/components/primitives/icon';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { requestPermission } from '@/core/notifications';
import { requestSpeechPermissions } from '@/core/speech/stt';
import { useActions, useSettings, useStore } from '@/core/store';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

type Step = 'welcome' | 'language' | 'mic' | 'notifications' | 'first' | 'done';

const ORDER: Step[] = ['welcome', 'language', 'mic', 'notifications', 'first', 'done'];

export default function OnboardingScreen() {
  const { t, direction } = useI18n();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const actions = useActions();
  const { state } = useStore();

  const [step, setStep] = useState<Step>('welcome');
  const index = ORDER.indexOf(step);

  const advance = () => setStep(ORDER[Math.min(index + 1, ORDER.length - 1)]);

  const finish = async () => {
    await actions.updateSettings({ onboardingComplete: true });
    router.replace('/');
  };

  // The first capture is the moment onboarding exists for; once one reminder
  // has landed, the last step becomes a confirmation rather than a prompt.
  const hasCaptured = state.reminders.length > 0 || state.notes.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View
        style={[
          row(direction),
          { justifyContent: 'space-between', alignItems: 'center', padding: space.lg },
        ]}
      >
        <View style={[row(direction), { gap: 6 }]}>
          {ORDER.slice(0, -1).map((item, position) => (
            <View
              key={item}
              style={{
                width: position === index ? 20 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: position <= index ? colors.accent : colors.border,
              }}
            />
          ))}
        </View>
        {step !== 'done' ? (
          <Touchable onPress={finish} accessibilityLabel={t('common.skip')} hitSlop={12}>
            <Text variant="label" color="textSecondary">
              {t('common.skip')}
            </Text>
          </Touchable>
        ) : null}
      </View>

      <Animated.View
        key={step}
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(140)}
        style={{ flex: 1, paddingHorizontal: space.xl, justifyContent: 'center', gap: space.xl }}
      >
        {step === 'welcome' ? (
          <Hero
            icon="brain"
            title={t('onboarding.welcomeTitle')}
            body={t('onboarding.welcomeBody')}
            display
          />
        ) : null}

        {step === 'language' ? (
          <>
            <Hero
              icon="translate"
              title={t('onboarding.languageTitle')}
              body={t('onboarding.languageBody')}
            />
            <View style={{ gap: space.md }}>
              <Text variant="label" color="textSecondary">
                {t('settings.uiLanguage')}
              </Text>
              <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
                <Chip
                  label={t('settings.langAuto')}
                  tone="outline"
                  selected={settings.uiLanguageAuto}
                  onPress={() => actions.updateSettings({ uiLanguageAuto: true })}
                />
                <Chip
                  label={t('settings.langEnglish')}
                  tone="outline"
                  selected={!settings.uiLanguageAuto && settings.uiLanguage === 'en'}
                  onPress={() =>
                    actions.updateSettings({ uiLanguageAuto: false, uiLanguage: 'en' })
                  }
                />
                <Chip
                  label={t('settings.langUrdu')}
                  tone="outline"
                  selected={!settings.uiLanguageAuto && settings.uiLanguage === 'ur'}
                  onPress={() =>
                    actions.updateSettings({ uiLanguageAuto: false, uiLanguage: 'ur' })
                  }
                />
              </View>

              <Text variant="label" color="textSecondary" style={{ paddingTop: space.md }}>
                {t('settings.inputLanguages')}
              </Text>
              <View style={[row(direction), { gap: space.sm, flexWrap: 'wrap' }]}>
                {(['en', 'ur', 'roman'] as const).map((language) => (
                  <Chip
                    key={language}
                    label={t(`language.${language}`)}
                    tone="outline"
                    selected={settings.inputLanguages.includes(language)}
                    onPress={() => {
                      const set = new Set(settings.inputLanguages);
                      if (set.has(language)) set.delete(language);
                      else set.add(language);
                      const next = Array.from(set);
                      void actions.updateSettings({
                        inputLanguages: next.length ? next : [language],
                      });
                    }}
                  />
                ))}
              </View>
            </View>
          </>
        ) : null}

        {step === 'mic' ? (
          <Hero icon="microphone" title={t('onboarding.micTitle')} body={t('onboarding.micBody')} />
        ) : null}

        {step === 'notifications' ? (
          <Hero
            icon="bell-ring-outline"
            title={t('onboarding.notifTitle')}
            body={t('onboarding.notifBody')}
          />
        ) : null}

        {step === 'first' ? (
          <>
            <Hero
              icon="waveform"
              title={t('onboarding.firstCaptureTitle')}
              body={t('onboarding.firstCaptureBody')}
            />
            <View style={{ alignItems: 'center', gap: space.md }}>
              <MicButton size={84} onPress={() => router.push('/capture')} />
              <Text variant="caption" color="textTertiary">
                {t('onboarding.firstCaptureCta')}
              </Text>
            </View>
          </>
        ) : null}

        {step === 'done' ? (
          <Hero
            icon="check-circle-outline"
            title={t('onboarding.doneTitle')}
            body={t('onboarding.doneBody')}
          />
        ) : null}
      </Animated.View>

      <View style={{ padding: space.xl, paddingBottom: insets.bottom + space.xl, gap: space.sm }}>
        {step === 'welcome' ? (
          <Button label={t('onboarding.welcomeCta')} full onPress={advance} />
        ) : null}
        {step === 'language' ? (
          <Button label={t('onboarding.languageCta')} full onPress={advance} />
        ) : null}

        {step === 'mic' ? (
          <>
            <Button
              label={t('onboarding.micCta')}
              full
              onPress={async () => {
                await requestSpeechPermissions();
                advance();
              }}
            />
            <Button label={t('common.notNow')} variant="ghost" full onPress={advance} />
          </>
        ) : null}

        {step === 'notifications' ? (
          <>
            <Button
              label={t('onboarding.notifCta')}
              full
              onPress={async () => {
                await requestPermission();
                advance();
              }}
            />
            <Button label={t('common.notNow')} variant="ghost" full onPress={advance} />
          </>
        ) : null}

        {step === 'first' ? (
          <Button
            label={hasCaptured ? t('common.continue') : t('onboarding.firstCaptureSkip')}
            variant={hasCaptured ? 'primary' : 'ghost'}
            full
            onPress={advance}
          />
        ) : null}

        {step === 'done' ? <Button label={t('onboarding.doneCta')} full onPress={finish} /> : null}
      </View>
    </View>
  );
}

function Hero({
  icon,
  title,
  body,
  display = false,
}: {
  icon: IconName;
  title: string;
  body: string;
  display?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: space.lg, alignItems: 'center' }}>
      <View
        style={{
          width: 76,
          height: 76,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accentSoft,
        }}
      >
        <Icon name={icon} size={34} color="accent" />
      </View>
      <Text variant={display ? 'display' : 'title'} display center>
        {title}
      </Text>
      <Text variant="body" color="textSecondary" center style={{ maxWidth: 340 }}>
        {body}
      </Text>
    </View>
  );
}
