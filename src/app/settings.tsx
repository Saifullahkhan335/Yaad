import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';

import { Banner } from '@/components/primitives/banner';
import { Chip } from '@/components/primitives/chip';
import { Screen } from '@/components/primitives/screen';
import { SettingRow, SettingsSection } from '@/components/primitives/setting-row';
import { Text } from '@/components/primitives/text';
import type { LanguageTag, RelativeTimeDefaults } from '@/core/models/types';
import { getPermissionStatus, requestPermission } from '@/core/notifications';
import { isLlmConfigured, llmTransport } from '@/core/parse';
import { useActions, useSettings } from '@/core/store';
import { minutesToClock, withMinutesFromMidnight } from '@/core/util/time';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

export default function SettingsScreen() {
  const settings = useSettings();
  const actions = useActions();
  const { t, n, direction } = useI18n();

  const [timePicker, setTimePicker] = useState<
    { key: keyof RelativeTimeDefaults | 'quietStart' | 'quietEnd'; minutes: number } | undefined
  >();
  const [notificationsDenied, setNotificationsDenied] = useState(false);

  React.useEffect(() => {
    void getPermissionStatus().then((status) => setNotificationsDenied(status === 'denied'));
  }, []);

  const clock = (minutes: number) => n(minutesToClock(minutes));

  const toggleInputLanguage = (language: LanguageTag) => {
    const current = new Set(settings.inputLanguages);
    if (current.has(language)) current.delete(language);
    else current.add(language);
    // At least one input language must remain, or capture has nothing to listen for.
    const next = Array.from(current);
    void actions.updateSettings({ inputLanguages: next.length ? next : [language] });
  };

  const relativeRows: { key: keyof RelativeTimeDefaults; label: string }[] = [
    { key: 'morning', label: t('settings.morningAt') },
    { key: 'afternoon', label: t('settings.afternoonAt') },
    { key: 'evening', label: t('settings.eveningAt') },
    { key: 'night', label: t('settings.nightAt') },
    { key: 'subah', label: t('settings.subahAt') },
  ];

  return (
    <Screen title={t('settings.title')} onBack={() => router.back()}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
        <SettingsSection title={t('settings.sectionLanguage')}>
          <SettingRow label={t('settings.uiLanguage')} help={t('settings.uiLanguageHelp')}>
            <View
              style={[row(direction), { gap: space.sm, flexWrap: 'wrap', paddingTop: space.sm }]}
            >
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
                onPress={() => actions.updateSettings({ uiLanguageAuto: false, uiLanguage: 'en' })}
              />
              <Chip
                label={t('settings.langUrdu')}
                tone="outline"
                selected={!settings.uiLanguageAuto && settings.uiLanguage === 'ur'}
                onPress={() => actions.updateSettings({ uiLanguageAuto: false, uiLanguage: 'ur' })}
              />
            </View>
          </SettingRow>

          <SettingRow label={t('settings.inputLanguages')} help={t('settings.inputLanguagesHelp')}>
            <View
              style={[row(direction), { gap: space.sm, flexWrap: 'wrap', paddingTop: space.sm }]}
            >
              {(['en', 'ur', 'roman'] as LanguageTag[]).map((language) => (
                <Chip
                  key={language}
                  label={t(`language.${language}`)}
                  tone="outline"
                  selected={settings.inputLanguages.includes(language)}
                  onPress={() => toggleInputLanguage(language)}
                />
              ))}
            </View>
          </SettingRow>

          <SettingRow
            label={t('settings.urduReadback')}
            help={t('settings.urduReadbackHelp')}
            toggle={{
              value: settings.urduReadback,
              onChange: (value) => actions.updateSettings({ urduReadback: value }),
            }}
          />

          <SettingRow label={t('settings.transliteration')}>
            <View style={[row(direction), { gap: space.sm, paddingTop: space.sm }]}>
              <Chip
                label={t('settings.translitScript')}
                tone="outline"
                selected={settings.transliteration === 'script'}
                onPress={() => actions.updateSettings({ transliteration: 'script' })}
              />
              <Chip
                label={t('settings.translitRoman')}
                tone="outline"
                selected={settings.transliteration === 'roman'}
                onPress={() => actions.updateSettings({ transliteration: 'roman' })}
              />
            </View>
          </SettingRow>

          <SettingRow label={t('settings.digits')}>
            <View style={[row(direction), { gap: space.sm, paddingTop: space.sm }]}>
              <Chip
                label={t('settings.digitsWestern')}
                tone="outline"
                selected={!settings.easternDigits}
                onPress={() => actions.updateSettings({ easternDigits: false })}
              />
              <Chip
                label={t('settings.digitsEastern')}
                tone="outline"
                selected={settings.easternDigits}
                onPress={() => actions.updateSettings({ easternDigits: true })}
              />
            </View>
          </SettingRow>
        </SettingsSection>

        <SettingsSection title={t('settings.sectionNotifications')}>
          {notificationsDenied ? (
            <View style={{ paddingBottom: space.md }}>
              <Banner
                tone="warning"
                icon="bell-off-outline"
                title={t('notifications.deniedTitle')}
                body={t('notifications.deniedBody')}
                actionLabel={t('common.allow')}
                onAction={async () => {
                  const granted = await requestPermission();
                  setNotificationsDenied(!granted);
                }}
              />
            </View>
          ) : null}

          <SettingRow
            label={t('settings.quietHours')}
            help={t('settings.quietHoursHelp')}
            toggle={{
              value: settings.quietHours.enabled,
              onChange: (value) =>
                actions.updateSettings({ quietHours: { ...settings.quietHours, enabled: value } }),
            }}
          />
          {settings.quietHours.enabled ? (
            <View style={[row(direction), { gap: space.sm, paddingBottom: space.md }]}>
              <Chip
                label={`${t('settings.quietFrom')} ${clock(settings.quietHours.start)}`}
                tone="outline"
                onPress={() =>
                  setTimePicker({ key: 'quietStart', minutes: settings.quietHours.start })
                }
              />
              <Chip
                label={`${t('settings.quietTo')} ${clock(settings.quietHours.end)}`}
                tone="outline"
                onPress={() => setTimePicker({ key: 'quietEnd', minutes: settings.quietHours.end })}
              />
            </View>
          ) : null}
        </SettingsSection>

        <SettingsSection title={t('settings.sectionAutomation')}>
          <SettingRow label={t('settings.relativeTimes')}>
            <View
              style={[row(direction), { gap: space.sm, flexWrap: 'wrap', paddingTop: space.sm }]}
            >
              {relativeRows.map((item) => (
                <Chip
                  key={item.key}
                  label={`${item.label} ${clock(settings.relativeTimes[item.key])}`}
                  tone="outline"
                  onPress={() =>
                    setTimePicker({ key: item.key, minutes: settings.relativeTimes[item.key] })
                  }
                />
              ))}
            </View>
          </SettingRow>

          <SettingRow
            label={t('settings.autoRollDefault')}
            toggle={{
              value: settings.defaultFollowUp.autoRollToTomorrow,
              onChange: (value) =>
                actions.updateSettings({
                  defaultFollowUp: { ...settings.defaultFollowUp, autoRollToTomorrow: value },
                }),
            }}
          />

          <SettingRow label={t('settings.defaultFollowUp')}>
            <View
              style={[row(direction), { gap: space.sm, flexWrap: 'wrap', paddingTop: space.sm }]}
            >
              {[0, 10, 15, 30, 60].map((minutes) => (
                <Chip
                  key={minutes}
                  label={minutes === 0 ? t('repeat.followUpOff') : `${n(minutes)}m`}
                  tone="outline"
                  selected={
                    minutes === 0
                      ? settings.defaultFollowUp.maxCount === 0
                      : settings.defaultFollowUp.intervalMinutes === minutes &&
                        settings.defaultFollowUp.maxCount > 0
                  }
                  onPress={() =>
                    actions.updateSettings({
                      defaultFollowUp: {
                        ...settings.defaultFollowUp,
                        intervalMinutes: minutes || settings.defaultFollowUp.intervalMinutes,
                        maxCount: minutes === 0 ? 0 : settings.defaultFollowUp.maxCount || 2,
                      },
                    })
                  }
                />
              ))}
            </View>
          </SettingRow>
        </SettingsSection>

        <SettingsSection title={t('settings.sectionPrivacy')}>
          <SettingRow label={t('settings.processing')} help={t('settings.processingHelp')}>
            <View style={[row(direction), { gap: space.sm, paddingTop: space.sm }]}>
              <Chip
                label={t('settings.processingOnDevice')}
                tone="outline"
                selected={settings.speechProcessing === 'onDevice'}
                onPress={() => actions.updateSettings({ speechProcessing: 'onDevice' })}
              />
              <Chip
                label={t('settings.processingCloud')}
                tone="outline"
                selected={settings.speechProcessing === 'cloud'}
                onPress={() => actions.updateSettings({ speechProcessing: 'cloud' })}
              />
            </View>
            <Text variant="caption" color="textTertiary" style={{ paddingTop: space.sm }}>
              {isLlmConfigured()
                ? `Cloud parsing: ${llmTransport()}`
                : 'Cloud parsing is not configured — Yaad is using the on-device parser.'}
            </Text>
          </SettingRow>

          <SettingRow
            label={t('settings.deleteAudio')}
            help={t('settings.deleteAudioHelp')}
            toggle={{
              value: settings.deleteAudioAfterTranscribe,
              onChange: (value) => actions.updateSettings({ deleteAudioAfterTranscribe: value }),
            }}
          />
        </SettingsSection>

        <SettingsSection title={t('settings.sectionAccount')}>
          <SettingRow label={t('settings.theme')}>
            <View style={[row(direction), { gap: space.sm, paddingTop: space.sm }]}>
              {(['system', 'light', 'dark'] as const).map((theme) => (
                <Chip
                  key={theme}
                  label={t(
                    theme === 'system'
                      ? 'settings.themeSystem'
                      : theme === 'light'
                        ? 'settings.themeLight'
                        : 'settings.themeDark',
                  )}
                  tone="outline"
                  selected={settings.theme === theme}
                  onPress={() => actions.updateSettings({ theme })}
                />
              ))}
            </View>
          </SettingRow>

          <SettingRow label={t('profile.title')} onPress={() => router.push('/profile')} />
        </SettingsSection>
      </ScrollView>

      {timePicker ? (
        <DateTimePicker
          value={withMinutesFromMidnight(new Date(), timePicker.minutes)}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event, selected) => {
            const key = timePicker.key;
            setTimePicker(undefined);
            if (event.type === 'dismissed' || !selected) return;
            const minutes = selected.getHours() * 60 + selected.getMinutes();
            if (key === 'quietStart') {
              void actions.updateSettings({
                quietHours: { ...settings.quietHours, start: minutes },
              });
            } else if (key === 'quietEnd') {
              void actions.updateSettings({ quietHours: { ...settings.quietHours, end: minutes } });
            } else {
              void actions.updateSettings({
                relativeTimes: { ...settings.relativeTimes, [key]: minutes },
              });
            }
          }}
        />
      ) : null}
    </Screen>
  );
}
