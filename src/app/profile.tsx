import { Directory, File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';

import { Banner } from '@/components/primitives/banner';
import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Screen } from '@/components/primitives/screen';
import { SettingRow, SettingsSection } from '@/components/primitives/setting-row';
import { Text } from '@/components/primitives/text';
import { resetDatabase } from '@/core/db';
import { useActions, useSettings, useStore } from '@/core/store';
import { buildExport, bundleToText, isSyncConfigured } from '@/core/sync';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useFormatters } from '@/hooks/use-formatters';
import { useI18n } from '@/i18n';

export default function ProfileScreen() {
  const { state } = useStore();
  const actions = useActions();
  const settings = useSettings();
  const { t, n, direction } = useI18n();
  const { relativeFromIso } = useFormatters();

  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState<number | undefined>();

  const exportBundle = async (format: 'json' | 'text') => {
    setBusy(true);
    try {
      const bundle = await buildExport();
      const contents = format === 'json' ? JSON.stringify(bundle, null, 2) : bundleToText(bundle);
      const stamp = new Date().toISOString().slice(0, 10);

      // Written into the documents directory first so the share sheet has a
      // real file to hand off, and the export survives if sharing is cancelled.
      const directory = new Directory(Paths.document, 'exports');
      if (!directory.exists) directory.create({ intermediates: true });
      const file = new File(directory, `yaad-${stamp}.${format === 'json' ? 'json' : 'txt'}`);
      if (file.exists) file.delete();
      file.create();
      file.write(contents);

      setExported(bundle.reminders.length + bundle.notes.length);
      await Share.share(
        format === 'json' ? { url: file.uri, message: file.uri } : { message: contents },
      );
    } catch {
      /* the file is still on disk; sharing is best-effort */
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(t('profile.deleteAccount'), t('profile.deleteAccountBody'), [
      { text: t('profile.deleteExportFirst'), onPress: () => exportBundle('json') },
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          await resetDatabase();
          await actions.reload();
          actions.showToast({ message: t('profile.deleted') });
          router.dismissTo('/');
        },
      },
    ]);
  };

  const syncLabel = !isSyncConfigured()
    ? t('settings.syncOff')
    : state.sync.status === 'syncing'
      ? t('sync.syncing')
      : state.sync.status === 'offline'
        ? t('common.offline')
        : state.sync.status === 'error'
          ? t('sync.failed')
          : t('sync.synced');

  return (
    <Screen title={t('profile.title')} onBack={() => router.back()}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm }}>
          <Text variant="heading" display>
            {t('profile.guest')}
          </Text>
          <Text variant="body" color="textSecondary">
            {t('profile.guestBody')}
          </Text>
        </View>

        {state.sync.status === 'error' ? (
          <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
            <Banner tone="warning" title={t('sync.failed')} body={t('sync.failedBody')} />
          </View>
        ) : null}

        <SettingsSection title={t('profile.syncStatus')}>
          <SettingRow
            label={t('settings.sync')}
            value={syncLabel}
            help={
              state.sync.lastSyncedAt
                ? t('profile.syncedAt', { time: relativeFromIso(state.sync.lastSyncedAt) })
                : t('profile.neverSynced')
            }
          />
          {state.sync.pending > 0 ? (
            <View style={[row(direction), { gap: space.sm, paddingBottom: space.md }]}>
              <Chip
                icon="cloud-upload-outline"
                label={t('profile.pendingChanges', { count: n(state.sync.pending) })}
                tone="outline"
              />
            </View>
          ) : null}
          {isSyncConfigured() ? (
            <Button
              label={t('profile.syncNow')}
              variant="secondary"
              icon="sync"
              busy={state.sync.status === 'syncing'}
              onPress={() => actions.syncNow()}
            />
          ) : (
            <Text variant="caption" color="textTertiary" style={{ paddingBottom: space.md }}>
              {t('profile.guestBody')}
            </Text>
          )}
        </SettingsSection>

        <SettingsSection title={t('profile.backup')}>
          {exported !== undefined ? (
            <View style={{ paddingBottom: space.md }}>
              <Banner
                tone="accent"
                icon="check"
                title={t('profile.exported', { count: n(exported) })}
              />
            </View>
          ) : null}
          <View
            style={[row(direction), { gap: space.sm, flexWrap: 'wrap', paddingBottom: space.md }]}
          >
            <Button
              label={t('profile.exportJson')}
              variant="secondary"
              icon="code-json"
              busy={busy}
              onPress={() => exportBundle('json')}
            />
            <Button
              label={t('profile.exportText')}
              variant="secondary"
              icon="text-box-outline"
              busy={busy}
              onPress={() => exportBundle('text')}
            />
          </View>
        </SettingsSection>

        <SettingsSection title={t('profile.deleteAccount')}>
          <Text variant="caption" color="textSecondary" style={{ paddingBottom: space.md }}>
            {t('profile.deleteAccountBody')}
          </Text>
          <Button
            label={t('profile.deleteAccount')}
            variant="danger"
            icon="delete-outline"
            onPress={confirmDelete}
          />
        </SettingsSection>

        <View style={{ padding: space.lg, paddingTop: space.xxl }}>
          <Text variant="caption" color="textTertiary">
            {`${t('common.appName')} · ${t('settings.about')} · ${settings.uiLanguage}`}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
