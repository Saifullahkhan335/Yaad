import * as Speech from 'expo-speech';

import { containsArabicScript } from '@/design/fonts';

/**
 * Urdu readback.
 *
 * Voice availability is a device fact, not a guarantee: many phones ship no
 * Urdu voice at all. We look one up once, cache the answer, and let the UI hide
 * the speaker button rather than play silence or English phonemes at someone.
 */

let urduVoiceId: string | null | undefined;

export async function findUrduVoice(): Promise<string | null> {
  if (urduVoiceId !== undefined) return urduVoiceId;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const match =
      voices.find((voice) => voice.language?.toLowerCase().startsWith('ur')) ??
      // Hindi shares most of the phoneme inventory and is far more widely
      // installed; it is a better last resort than an English voice.
      voices.find((voice) => voice.language?.toLowerCase().startsWith('hi'));
    urduVoiceId = match?.identifier ?? null;
  } catch {
    urduVoiceId = null;
  }
  return urduVoiceId;
}

export async function isUrduReadbackAvailable(): Promise<boolean> {
  return (await findUrduVoice()) !== null;
}

export type SpeakOptions = {
  /** Forces a language; otherwise it is inferred from the script of the text. */
  language?: 'en' | 'ur';
  onDone?: () => void;
  onError?: () => void;
};

export async function speak(text: string, options: SpeakOptions = {}): Promise<void> {
  if (!text.trim()) return;
  const isUrdu = options.language === 'ur' || (!options.language && containsArabicScript(text));

  const voice = isUrdu ? await findUrduVoice() : null;
  Speech.speak(text, {
    language: isUrdu ? 'ur-PK' : 'en-US',
    ...(voice ? { voice } : {}),
    // Urdu voices tend to run fast; a touch slower is easier to follow.
    rate: isUrdu ? 0.9 : 1.0,
    pitch: 1.0,
    onDone: options.onDone,
    onError: options.onError,
    onStopped: options.onDone,
  });
}

export function stopSpeaking() {
  Speech.stop().catch(() => undefined);
}

export async function isSpeaking(): Promise<boolean> {
  try {
    return await Speech.isSpeakingAsync();
  } catch {
    return false;
  }
}
