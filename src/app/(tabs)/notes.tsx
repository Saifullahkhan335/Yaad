import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { NoteCard } from '@/components/notes/note-card';
import { EmptyState } from '@/components/primitives/empty-state';
import { Icon } from '@/components/primitives/icon';
import { Screen, SectionHeader, TAB_BAR_CLEARANCE } from '@/components/primitives/screen';
import { Segmented } from '@/components/primitives/segmented';
import { ListSkeleton } from '@/components/primitives/skeleton';
import { Touchable } from '@/components/primitives/touchable';
import { createNote } from '@/core/models/defaults';
import { useActions, useStore } from '@/core/store';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

export default function NotesScreen() {
  const { state } = useStore();
  const actions = useActions();
  const { t, direction } = useI18n();

  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const notes = useMemo(() => {
    const live = state.notes.filter((note) => !note.deletedAt);
    return tagFilter === 'all' ? live : live.filter((note) => note.tags.includes(tagFilter));
  }, [state.notes, tagFilter]);

  const pinned = notes.filter((note) => note.pinned);
  const others = notes.filter((note) => !note.pinned);

  const createAndOpen = async () => {
    const note = await actions.saveNote(createNote({ language: 'en', createdVia: 'text' }));
    router.push({ pathname: '/note/[id]', params: { id: note.id } });
  };

  const tagOptions = [
    { value: 'all', label: t('common.all') },
    ...state.tags.map((tag) => ({ value: tag.id, label: tag.name })),
  ];

  const section = (label: string, items: typeof notes) => {
    if (items.length === 0) return null;
    return (
      <View>
        <SectionHeader label={label} count={items.length} />
        <View
          style={{
            paddingHorizontal: space.lg,
            gap: space.sm,
            ...(layout === 'grid'
              ? { flexDirection: direction === 'rtl' ? 'row-reverse' : 'row', flexWrap: 'wrap' }
              : {}),
          }}
        >
          {items.map((note) => (
            <View key={note.id} style={layout === 'grid' ? { width: '48%' } : undefined}>
              <NoteCard
                note={note}
                layout={layout}
                onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
                onTogglePin={() => actions.toggleNotePin(note.id)}
              />
            </View>
          ))}
        </View>
      </View>
    );
  };

  return (
    <Screen
      title={t('notes.title')}
      showTopBarActions
      right={
        <View style={[row(direction), { gap: space.lg, alignItems: 'center' }]}>
          <Touchable
            onPress={() => setLayout(layout === 'grid' ? 'list' : 'grid')}
            accessibilityLabel={t(layout === 'grid' ? 'notes.listView' : 'notes.gridView')}
            hitSlop={12}
          >
            <Icon
              name={layout === 'grid' ? 'view-list-outline' : 'view-grid-outline'}
              size={24}
              color="text"
            />
          </Touchable>
          <Touchable onPress={createAndOpen} accessibilityLabel={t('notes.newNote')} hitSlop={12}>
            <Icon name="plus" size={26} color="accent" />
          </Touchable>
        </View>
      }
    >
      {state.tags.length > 0 ? (
        <View style={{ paddingBottom: space.sm }}>
          <Segmented options={tagOptions} value={tagFilter} onChange={setTagFilter} />
        </View>
      ) : null}

      {!state.ready ? (
        <ListSkeleton />
      ) : notes.length === 0 ? (
        <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}>
          {tagFilter === 'all' ? (
            <EmptyState
              icon="note-plus-outline"
              tone="inviting"
              title={t('notes.emptyTitle')}
              body={t('notes.emptyBody')}
              actionLabel={t('notes.newNote')}
              onAction={createAndOpen}
            />
          ) : (
            <EmptyState
              icon="tag-off-outline"
              title={t('notes.emptyFilterTitle')}
              body={t('notes.emptyFilterBody')}
              actionLabel={t('common.clear')}
              onAction={() => setTagFilter('all')}
            />
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}>
          {section(t('notes.pinned'), pinned)}
          {section(t('notes.others'), others)}
        </ScrollView>
      )}
    </Screen>
  );
}
