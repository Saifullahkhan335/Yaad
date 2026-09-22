import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { NoteCard } from '@/components/notes/note-card';
import { Chip } from '@/components/primitives/chip';
import { EmptyState } from '@/components/primitives/empty-state';
import { Icon } from '@/components/primitives/icon';
import { Screen, SectionHeader } from '@/components/primitives/screen';
import { Segmented } from '@/components/primitives/segmented';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { ReminderRow } from '@/components/reminders/reminder-row';
import { useActions, useStore } from '@/core/store';
import { search, type SearchScope } from '@/core/store/selectors';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

const RECENTS_LIMIT = 6;

export default function SearchScreen() {
  const { state } = useStore();
  const actions = useActions();
  const { t, direction } = useI18n();
  const colors = useColors();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [recents, setRecents] = useState<string[]>([]);

  const results = useMemo(
    () =>
      search(query, scope, { reminders: state.reminders, notes: state.notes, tags: state.tags }),
    [query, scope, state.reminders, state.notes, state.tags],
  );

  const total = results.reminders.length + results.notes.length + results.tags.length;

  const remember = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setRecents((current) =>
      [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, RECENTS_LIMIT),
    );
  };

  const scopes: { value: SearchScope; label: string }[] = [
    { value: 'all', label: t('search.scopeAll') },
    { value: 'reminders', label: t('search.scopeReminders') },
    { value: 'notes', label: t('search.scopeNotes') },
    { value: 'tags', label: t('search.scopeTags') },
  ];

  return (
    <Screen title={t('search.title')} onBack={() => router.back()}>
      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
        <View
          style={[
            row(direction),
            {
              alignItems: 'center',
              gap: space.sm,
              backgroundColor: colors.surfaceAlt,
              borderRadius: radius.md,
              paddingHorizontal: space.md,
              minHeight: 48,
            },
          ]}
        >
          <Icon name="magnify" size={20} color="textTertiary" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => remember(query)}
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.textTertiary}
            autoFocus
            returnKeyType="search"
            style={{
              flex: 1,
              fontSize: 17,
              color: colors.text,
              minHeight: 48,
              textAlign: direction === 'rtl' ? 'right' : 'left',
            }}
            accessibilityLabel={t('search.placeholder')}
          />
          {query ? (
            <Touchable
              onPress={() => setQuery('')}
              accessibilityLabel={t('common.clear')}
              hitSlop={10}
            >
              <Icon name="close-circle" size={18} color="textTertiary" />
            </Touchable>
          ) : (
            <Touchable
              onPress={() => router.replace('/capture')}
              accessibilityLabel={t('search.voiceSearch')}
              hitSlop={10}
            >
              <Icon name="microphone-outline" size={20} color="accent" />
            </Touchable>
          )}
        </View>

        <Segmented options={scopes} value={scope} onChange={setScope} scrollable={false} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxxl }}
        keyboardShouldPersistTaps="handled"
      >
        {!query.trim() ? (
          <>
            {recents.length > 0 ? (
              <View>
                <View
                  style={[
                    row(direction),
                    {
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: space.lg,
                      paddingTop: space.xl,
                    },
                  ]}
                >
                  <Text
                    variant="caption"
                    color="textTertiary"
                    style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}
                  >
                    {t('search.recents')}
                  </Text>
                  <Touchable
                    onPress={() => setRecents([])}
                    accessibilityLabel={t('search.clearRecents')}
                    hitSlop={10}
                  >
                    <Text variant="caption" color="accent">
                      {t('search.clearRecents')}
                    </Text>
                  </Touchable>
                </View>
                <View
                  style={[
                    row(direction),
                    {
                      gap: space.sm,
                      flexWrap: 'wrap',
                      paddingHorizontal: space.lg,
                      paddingTop: space.sm,
                    },
                  ]}
                >
                  {recents.map((item) => (
                    <Chip key={item} label={item} tone="outline" onPress={() => setQuery(item)} />
                  ))}
                </View>
              </View>
            ) : null}
            <EmptyState
              icon="magnify"
              title={t('search.startTitle')}
              body={t('search.startBody')}
            />
          </>
        ) : total === 0 ? (
          <EmptyState
            icon="text-search"
            title={t('search.noResultsTitle', { query: query.trim() })}
            body={t('search.noResultsBody')}
          />
        ) : (
          <>
            {results.reminders.length > 0 ? (
              <View>
                <SectionHeader
                  label={t('search.resultsReminders')}
                  count={results.reminders.length}
                />
                {results.reminders.map((reminder) => (
                  <ReminderRow
                    key={reminder.id}
                    reminder={reminder}
                    onPress={() => {
                      remember(query);
                      router.push({ pathname: '/reminder/[id]', params: { id: reminder.id } });
                    }}
                    onToggleComplete={() => actions.completeReminder(reminder.id)}
                  />
                ))}
              </View>
            ) : null}

            {results.notes.length > 0 ? (
              <View>
                <SectionHeader label={t('search.resultsNotes')} count={results.notes.length} />
                <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
                  {results.notes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      layout="list"
                      onPress={() => {
                        remember(query);
                        router.push({ pathname: '/note/[id]', params: { id: note.id } });
                      }}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {results.tags.length > 0 ? (
              <View>
                <SectionHeader label={t('search.scopeTags')} count={results.tags.length} />
                <View
                  style={[
                    row(direction),
                    { gap: space.sm, flexWrap: 'wrap', paddingHorizontal: space.lg },
                  ]}
                >
                  {results.tags.map((tag) => (
                    <Chip key={tag.id} label={tag.name} icon="tag-outline" tone="outline" />
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
