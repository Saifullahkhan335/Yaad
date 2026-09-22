import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import React, { useState } from 'react';
import { View } from 'react-native';

import type { MediaRef } from '@/core/models/types';
import { deleteMedia, persistMedia } from '@/core/util/media';
import { space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

import { Button } from '../primitives/button';
import { Text } from '../primitives/text';

/** Records, plays back and replaces a single attached voice clip. */
export function VoiceClipRecorder({
  clip,
  onChange,
}: {
  clip?: MediaRef;
  onChange: (clip: MediaRef | undefined) => void;
}) {
  const { t, direction, n } = useI18n();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const player = useAudioPlayer(clip ? { uri: clip.uri } : null);
  const playerStatus = useAudioPlayerStatus(player);
  const [denied, setDenied] = useState(false);

  const start = async () => {
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setDenied(true);
      return;
    }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  const stop = async () => {
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri) return;
    if (clip) deleteMedia(clip);
    onChange(persistMedia(uri, 'audio', recorderState.durationMillis));
  };

  const seconds = Math.round((recorderState.durationMillis ?? 0) / 1000);

  return (
    <View style={{ gap: space.sm }}>
      <View style={[row(direction), { gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }]}>
        {recorderState.isRecording ? (
          <Button label={t('context.stopRecording')} icon="stop" variant="danger" onPress={stop} />
        ) : (
          <Button
            label={clip ? t('common.retry') : t('context.recordClip')}
            icon="microphone"
            variant="secondary"
            onPress={start}
          />
        )}

        {clip && !recorderState.isRecording ? (
          <>
            <Button
              label={playerStatus.playing ? t('review.stopReading') : t('context.playClip')}
              icon={playerStatus.playing ? 'pause' : 'play'}
              variant="secondary"
              onPress={() => {
                if (playerStatus.playing) {
                  player.pause();
                } else {
                  player.seekTo(0);
                  player.play();
                }
              }}
            />
            <Button
              label={t('common.remove')}
              variant="ghost"
              onPress={() => {
                deleteMedia(clip);
                onChange(undefined);
              }}
            />
          </>
        ) : null}
      </View>

      {recorderState.isRecording ? (
        <Text variant="caption" color="danger">
          {`${t('capture.recording')} · ${n(seconds)}s`}
        </Text>
      ) : null}

      {denied ? (
        <Text variant="caption" color="warning">
          {t('capture.micDeniedBody')}
        </Text>
      ) : null}
    </View>
  );
}
