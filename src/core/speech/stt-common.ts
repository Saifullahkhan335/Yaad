import type { LanguageTag } from '@/core/models/types';

/**
 * Types and helpers shared by the native (`stt.ts`) and browser (`stt.web.ts`)
 * speech-to-text implementations, so both expose the same surface.
 */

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
  /** The recognizer is not ready yet, e.g. a browser downloading its on-device model. */
  | { type: 'preparing' }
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
