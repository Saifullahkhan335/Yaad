import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MicButton } from '@/components/capture/mic-button';
import { Waveform } from '@/components/capture/waveform';
import { Banner } from '@/components/primitives/banner';
import { Button } from '@/components/primitives/button';
import { Chip } from '@/components/primitives/chip';
import { Icon } from '@/components/primitives/icon';
import { Text } from '@/components/primitives/text';
import { Touchable } from '@/components/primitives/touchable';
import { setCaptureDraft } from '@/core/capture/draft';
import type { LanguageTag } from '@/core/models/types';
import { parseCapture } from '@/core/parse';
import {
  abortListening,
  isSpeechRecognitionAvailable,
  requestSpeechPermissions,
  startListening,
  stopListening,
  subscribe,
} from '@/core/speech/stt';
import { useActions, useSettings } from '@/core/store';
import { newId } from '@/core/util/id';
import { persistMedia } from '@/core/util/media';
import { nowIso } from '@/core/util/time';
import { useColors } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { row } from '@/design/rtl';
import { useI18n } from '@/i18n';

type Phase =
  | 'starting'
  | 'preparing'
  | 'listening'
  | 'processing'
  | 'typing'
  | 'no-speech'
  | 'mic-denied'
  | 'stt-unavailable'
  | 'stt-failed'
  | 'stt-browser';

export default function CaptureScreen() {
  const { t, direction } = useI18n();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const actions = useActions();

  const [phase, setPhase] = useState<Phase>('starting');
  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState('');
  const [level, setLevel] = useState(0);
  const [intent, setIntent] = useState<'reminder' | 'note'>('reminder');
  const [forcedLanguage, setForcedLanguage] = useState<LanguageTag | 'auto'>('auto');

  // Audio is recorded alongside recognition so a transcription failure still
  // leaves something to fall back on.
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const finished = useRef(false);

  /**
   * The recognizer options change when the user cycles the language chip, but
   * the start-on-open effect must not re-run because of it. A ref carries the
   * latest options so the start helper can stay stable.
   */
  const optionsRef = useRef<{ language: LanguageTag; onDeviceOnly: boolean }>({
    language: forcedLanguage === 'auto' ? (settings.inputLanguages[0] ?? 'ur') : forcedLanguage,
    onDeviceOnly: settings.speechProcessing === 'onDevice',
  });
  useEffect(() => {
    optionsRef.current = {
      language: forcedLanguage === 'auto' ? (settings.inputLanguages[0] ?? 'ur') : forcedLanguage,
      onDeviceOnly: settings.speechProcessing === 'onDevice',
    };
  }, [forcedLanguage, settings.inputLanguages, settings.speechProcessing]);

  const beginListening = useCallback(() => {
    const started = startListening({ ...optionsRef.current, persistAudio: true });
    if (!started) setPhase('stt-failed');
    return started;
  }, []);

  const close = useCallback(() => {
    abortListening();
    if (recorderState.isRecording) recorder.stop().catch(() => undefined);
    router.back();
  }, [recorder, recorderState.isRecording]);

  /** Parses whatever text we ended up with and moves to the review card. */
  const finish = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setPhase('no-speech');
        return;
      }
      finished.current = true;
      setPhase('processing');
      stopListening();

      let clipUri: string | undefined;
      if (recorderState.isRecording) {
        await recorder.stop().catch(() => undefined);
        clipUri = recorder.uri ?? undefined;
      }

      const capture = await parseCapture(trimmed, {
        now: new Date(),
        relativeTimes: settings.relativeTimes,
      });

      // The toggle on this screen is the user's explicit choice; it beats the
      // parser's guess about what kind of thing this is.
      const typed = { ...capture, type: intent, confidence: { ...capture.confidence, type: 1 } };
      if (forcedLanguage !== 'auto') typed.language = forcedLanguage;

      // Audio is kept only when the user asked for it to be kept.
      const audioClip =
        clipUri && !settings.deleteAudioAfterTranscribe
          ? persistMedia(clipUri, 'audio', recorderState.durationMillis)
          : undefined;

      setCaptureDraft({ capture: typed, audioClip });
      router.replace('/review');
    },
    [recorder, recorderState, settings, intent, forcedLanguage],
  );

  /*
   * Recognizer events. Subscribed once for the life of the screen; the latest
   * transcript and `finish` are read through refs, so a new result does not
   * tear down and re-add the listeners mid-session.
   */
  const transcriptRef = useRef('');
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  useEffect(() => {
    const unsubscribe = subscribe((event) => {
      switch (event.type) {
        case 'start':
          setPhase('listening');
          break;
        case 'preparing':
          setPhase('preparing');
          break;
        case 'result':
          transcriptRef.current = event.transcript;
          setTranscript(event.transcript);
          if (event.isFinal && event.transcript.trim()) void finishRef.current(event.transcript);
          break;
        case 'volume':
          // The recognizer reports roughly -2..10; normalise to 0..1.
          setLevel(Math.max(0, Math.min(1, (event.value + 2) / 12)));
          break;
        case 'nomatch':
          if (!finished.current) setPhase('no-speech');
          break;
        case 'error':
          if (finished.current) break;
          if (event.code === 'not-allowed') setPhase('mic-denied');
          else if (event.code === 'browser-unsupported') setPhase('stt-browser');
          else setPhase('stt-failed');
          break;
        case 'end': {
          setLevel(0);
          if (finished.current) break;
          const heard = transcriptRef.current.trim();
          setPhase((current) =>
            current === 'listening' ? (heard ? 'processing' : 'no-speech') : current,
          );
          if (heard) void finishRef.current(heard);
          break;
        }
      }
    });
    return unsubscribe;
  }, []);

  /* Start as soon as the screen opens — time-to-capture is the whole point. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        setPhase('mic-denied');
        return;
      }

      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });

      if (!isSpeechRecognitionAvailable()) {
        // Expo Go, or a device with no recognizer. Record anyway so the words
        // are not lost, and let the user type.
        await recorder.prepareToRecordAsync().catch(() => undefined);
        recorder.record();
        setPhase('stt-unavailable');
        return;
      }

      const granted = await requestSpeechPermissions();
      if (cancelled) return;
      if (!granted) {
        setPhase('mic-denied');
        return;
      }

      beginListening();
    })();

    return () => {
      cancelled = true;
      abortListening();
    };
  }, [recorder, beginListening]);

  /* A failed transcription keeps the audio so it can be handled later. */
  const stashPendingCapture = useCallback(async () => {
    if (!recorderState.isRecording && !recorder.uri) return;
    if (recorderState.isRecording) await recorder.stop().catch(() => undefined);
    const uri = recorder.uri;
    if (!uri) return;
    const clip = persistMedia(uri, 'audio', recorderState.durationMillis);
    await actions.addPendingCapture({
      id: newId('pc'),
      audioUri: clip.uri,
      intent,
      reason: phase === 'stt-unavailable' ? 'stt-unavailable' : 'stt-failed',
      createdAt: nowIso(),
    });
  }, [recorder, recorderState, actions, intent, phase]);

  const listening = phase === 'listening' || phase === 'starting' || phase === 'preparing';
  const showTextInput =
    phase === 'typing' ||
    phase === 'stt-unavailable' ||
    phase === 'mic-denied' ||
    phase === 'stt-browser';

  const inputStyle = {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    minHeight: 96,
    color: colors.text,
    fontSize: 17,
    textAlignVertical: 'top' as const,
    textAlign: direction === 'rtl' ? ('right' as const) : ('left' as const),
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View
        style={[
          row(direction),
          { justifyContent: 'space-between', alignItems: 'center', padding: space.lg },
        ]}
      >
        <Touchable onPress={close} accessibilityLabel={t('common.close')} hitSlop={12}>
          <Icon name="close" size={26} color="text" />
        </Touchable>

        <View style={[row(direction), { gap: space.sm }]}>
          <Chip
            label={t('capture.asReminder')}
            tone="outline"
            selected={intent === 'reminder'}
            onPress={() => setIntent('reminder')}
          />
          <Chip
            label={t('capture.asNote')}
            tone="outline"
            selected={intent === 'note'}
            onPress={() => setIntent('note')}
          />
        </View>
      </View>

      <View style={{ flex: 1, paddingHorizontal: space.lg, gap: space.lg }}>
        {phase === 'mic-denied' ? (
          <Banner
            tone="warning"
            icon="microphone-off"
            title={t('capture.micDeniedTitle')}
            body={t('capture.micDeniedBody')}
            actionLabel={Platform.OS === 'web' ? undefined : t('capture.micDeniedCta')}
            onAction={Platform.OS === 'web' ? undefined : () => Linking.openSettings()}
          />
        ) : null}

        {phase === 'stt-unavailable' ? (
          <Banner
            tone="info"
            icon="text-recognition"
            title={t('capture.sttUnavailableTitle')}
            body={t('capture.sttUnavailableBody')}
          />
        ) : null}

        {phase === 'stt-failed' ? (
          <Banner
            tone="warning"
            icon="cloud-off-outline"
            title={t('capture.sttDownTitle')}
            body={t('capture.sttDownBody')}
            actionLabel={t('capture.sttDownSaved')}
            onAction={() => {
              void stashPendingCapture();
              setPhase('typing');
            }}
          />
        ) : null}

        {phase === 'stt-browser' ? (
          <Banner
            tone="warning"
            icon="microphone-off"
            title={t('capture.sttBrowserTitle')}
            body={t('capture.sttBrowserBody')}
          />
        ) : null}

        {phase === 'no-speech' ? (
          <Banner
            tone="info"
            icon="ear-hearing-off"
            title={t('capture.noSpeechTitle')}
            body={t('capture.noSpeechBody')}
          />
        ) : null}

        <View style={{ flex: 1, justifyContent: 'center', gap: space.xl }}>
          {!showTextInput ? <Waveform level={level} active={phase === 'listening'} /> : null}

          {!showTextInput ? (
            <View style={{ gap: space.sm }}>
              <Text variant="body" color="textSecondary" center>
                {phase === 'processing'
                  ? t('capture.processing')
                  : phase === 'preparing'
                    ? t('capture.preparingVoice')
                    : t('capture.listening')}
              </Text>
              {!transcript ? (
                <Text variant="caption" color="textTertiary" center>
                  {settings.inputLanguages.includes('en')
                    ? t('capture.hint')
                    : t('capture.hintUrdu')}
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Live preview: the words appear as they are recognised, so the
              speaker can see they are being heard correctly. */}
          {!showTextInput && phase !== 'stt-failed' ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                gap: space.xs,
                padding: space.lg,
                minHeight: 112,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: transcript ? colors.accent : colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <Text variant="micro" color="textTertiary">
                {t('capture.livePreview')}
              </Text>
              {transcript ? (
                <Text variant="title" display>
                  {transcript}
                </Text>
              ) : (
                <Text variant="body" color="textTertiary">
                  {t('capture.livePreviewEmpty')}
                </Text>
              )}
            </View>
          ) : null}

          {showTextInput ? (
            <View style={{ gap: space.md }}>
              <TextInput
                value={typed}
                onChangeText={setTyped}
                placeholder={t('capture.hint')}
                placeholderTextColor={colors.textTertiary}
                multiline
                autoFocus
                style={inputStyle}
                accessibilityLabel={t('capture.typeInstead')}
              />
              <Button
                label={t('common.continue')}
                full
                disabled={!typed.trim()}
                onPress={() => finish(typed)}
              />
            </View>
          ) : null}
        </View>

        <View
          style={{ alignItems: 'center', gap: space.md, paddingBottom: insets.bottom + space.xl }}
        >
          {!showTextInput ? (
            <>
              <MicButton
                size={76}
                listening={phase === 'listening'}
                onPress={() => {
                  if (phase === 'listening') {
                    if (transcript.trim()) void finish(transcript);
                    else stopListening();
                  } else {
                    transcriptRef.current = '';
                    setTranscript('');
                    setPhase('starting');
                    beginListening();
                  }
                }}
              />
              <Text variant="caption" color="textTertiary">
                {listening ? t('capture.tapToStop') : t('capture.tapToStart')}
              </Text>
            </>
          ) : null}

          <View
            style={[
              row(direction),
              { gap: space.sm, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' },
            ]}
          >
            <Chip
              icon="translate"
              label={
                forcedLanguage === 'auto'
                  ? t('capture.autoDetect')
                  : t('capture.languageForced', { language: t(`language.${forcedLanguage}`) })
              }
              tone={forcedLanguage === 'auto' ? 'outline' : 'accent'}
              accessibilityLabel={t('capture.tapLanguageToChange')}
              onPress={() => {
                const cycle: (LanguageTag | 'auto')[] = ['auto', 'en', 'ur', 'roman'];
                const next = cycle[(cycle.indexOf(forcedLanguage) + 1) % cycle.length];
                setForcedLanguage(next);
                if (phase === 'listening') {
                  stopListening();
                  // The recognizer needs a beat to release the mic before it
                  // can start again on the new locale.
                  setTimeout(() => {
                    optionsRef.current = {
                      language: next === 'auto' ? (settings.inputLanguages[0] ?? 'ur') : next,
                      onDeviceOnly: settings.speechProcessing === 'onDevice',
                    };
                    beginListening();
                  }, 150);
                }
              }}
            />
            {!showTextInput ? (
              <Chip
                icon="keyboard-outline"
                label={t('capture.typeInstead')}
                tone="outline"
                onPress={() => {
                  stopListening();
                  setTyped(transcript);
                  setPhase('typing');
                }}
              />
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}
