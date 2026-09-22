import type { LanguageTag } from '@/core/models/types';

/**
 * Speech-to-text, loaded lazily on purpose.
 *
 * `expo-speech-recognition` calls `requireNativeModule` at import time, which
 * throws inside Expo Go where the native module is not bundled. Requiring it
 * behind a try/catch keeps the whole app runnable in Expo Go — capture falls
 * back to recording the audio and typing the text, and nothing crashes.
 */

type Subscription = { remove: () => void };

type NativeModule = {
  start: (options: Record<string, unknown>) => void;
  stop: () => void;
  abort: () => void;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  getPermissionsAsync: () => Promise<{ granted: boolean; status: string }>;
  isRecognitionAvailable: () => boolean;
  supportsOnDeviceRecognition: () => boolean;
  supportsRecording: () => boolean;
  addListener: (event: string, listener: (payload: never) => void) => Subscription;
};

let cached: NativeModule | null | undefined;

function nativeModule(): NativeModule | null {
  if (cached !== undefined) return cached;
  try {
    // Deliberately dynamic. A static import evaluates `requireNativeModule` at
    // module load, which throws in Expo Go and would take the whole app down
    // before the fallback could run.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule: NativeModule;
    };
    cached = mod.ExpoSpeechRecognitionModule ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

export function isSpeechRecognitionAvailable(): boolean {
  const module = nativeModule();
  if (!module) return false;
  try {
    return module.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export function supportsOnDeviceRecognition(): boolean {
  const module = nativeModule();
  try {
    return module?.supportsOnDeviceRecognition() ?? false;
  } catch {
    return false;
  }
}

export async function requestSpeechPermissions(): Promise<boolean> {
  const module = nativeModule();
  if (!module) return false;
  try {
    const result = await module.requestPermissionsAsync();
    return result.granted;
  } catch {
    return false;
  }
}

export async function getSpeechPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const module = nativeModule();
  if (!module) return 'undetermined';
  try {
    const result = await module.getPermissionsAsync();
    if (result.granted) return 'granted';
    return result.status === 'undetermined' ? 'undetermined' : 'denied';
  } catch {
    return 'undetermined';
  }
}

/** BCP-47 tags the recognizer understands, per input language. */
export function recognizerLocale(language: LanguageTag | 'auto'): string {
  switch (language) {
    case 'ur':
    case 'roman':
    case 'mixed':
      return 'ur-PK';
    case 'en':
      return 'en-US';
    default:
      return 'ur-PK';
  }
}

export type SttEvent =
  | { type: 'start' }
  | { type: 'result'; transcript: string; isFinal: boolean }
  | { type: 'volume'; value: number }
  | { type: 'end' }
  | { type: 'nomatch' }
  | { type: 'error'; code: string; message: string };

export type StartOptions = {
  language: LanguageTag | 'auto';
  /** Keep the audio file so it can be attached, or transcribed later. */
  persistAudio?: boolean;
  /** Force the on-device recognizer, for the privacy setting. */
  onDeviceOnly?: boolean;
};

export function startListening(options: StartOptions): boolean {
  const module = nativeModule();
  if (!module) return false;
  try {
    module.start({
      lang: recognizerLocale(options.language),
      interimResults: true,
      continuous: false,
      requiresOnDeviceRecognition: options.onDeviceOnly ?? false,
      addsPunctuation: true,
      recordingOptions: { persist: options.persistAudio ?? true },
      volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    });
    return true;
  } catch {
    return false;
  }
}

export function stopListening() {
  try {
    nativeModule()?.stop();
  } catch {
    /* already stopped */
  }
}

export function abortListening() {
  try {
    nativeModule()?.abort();
  } catch {
    /* already stopped */
  }
}

/**
 * Subscribes to every recognizer event as one stream, so the capture screen has
 * a single place to handle results, levels and failures.
 */
export function subscribe(handler: (event: SttEvent) => void): () => void {
  const module = nativeModule();
  if (!module) return () => undefined;

  const subs: Subscription[] = [];
  const on = (name: string, map: (payload: never) => SttEvent | undefined) => {
    try {
      subs.push(
        module.addListener(name, (payload: never) => {
          const event = map(payload);
          if (event) handler(event);
        }),
      );
    } catch {
      /* event not supported on this platform */
    }
  };

  on('start', () => ({ type: 'start' }));
  on('end', () => ({ type: 'end' }));
  on('nomatch', () => ({ type: 'nomatch' }));
  on('result', (payload: never) => {
    const data = payload as unknown as {
      results?: { transcript?: string }[];
      isFinal?: boolean;
    };
    const transcript = data.results?.[0]?.transcript ?? '';
    return { type: 'result', transcript, isFinal: Boolean(data.isFinal) };
  });
  on('volumechange', (payload: never) => {
    const data = payload as unknown as { value?: number };
    return { type: 'volume', value: data.value ?? 0 };
  });
  on('error', (payload: never) => {
    const data = payload as unknown as { error?: string; message?: string };
    return { type: 'error', code: data.error ?? 'unknown', message: data.message ?? '' };
  });

  return () => {
    for (const sub of subs) {
      try {
        sub.remove();
      } catch {
        /* already removed */
      }
    }
  };
}
