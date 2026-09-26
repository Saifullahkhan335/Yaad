import { recognizerLocale, type SttEvent, type StartOptions } from './stt-common';

export { recognizerLocale } from './stt-common';
export type { SttEvent, StartOptions } from './stt-common';

/**
 * Speech-to-text for the web build, written directly against the browser's
 * Web Speech API.
 *
 * `expo-speech-recognition`'s web shim only knows the cloud recognizer, and
 * that recognizer depends on Google's speech service — Chrome has it, but
 * Chromium browsers such as Arc and Brave do not, and fail every session
 * with a `network` error. Recent Chromium also ships an on-device recognizer
 * (`processLocally`), which works in those browsers, so this module prefers it
 * and falls back between the two. It also meters the mic itself, because the
 * browser API reports no volume for the waveform.
 */

type AvailabilityStatus = 'unavailable' | 'downloadable' | 'downloading' | 'available';
type LocalOptions = { langs: string[]; processLocally: true };

type RecognitionResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onnomatch: (() => void) | null;
  onresult: ((event: { results: RecognitionResultList }) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionConstructor = {
  new (): Recognition;
  available?: (options: LocalOptions) => Promise<AvailabilityStatus>;
  install?: (options: LocalOptions) => Promise<boolean>;
};

function recognitionClass(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** Errors that mean this browser has no cloud recognizer, rather than a problem with the audio. */
const CLOUD_UNAVAILABLE = new Set(['network', 'service-not-allowed', 'language-not-supported']);

const INSTALL_TIMEOUT_MS = 15_000;

const handlers = new Set<(event: SttEvent) => void>();
function emit(event: SttEvent) {
  for (const handler of handlers) handler(event);
}

async function localStatus(
  Recognizer: RecognitionConstructor,
  lang: string,
): Promise<AvailabilityStatus> {
  if (typeof Recognizer.available !== 'function') return 'unavailable';
  try {
    return await Recognizer.available({ langs: [lang], processLocally: true });
  } catch {
    return 'unavailable';
  }
}

/* ---- Mic level, for the waveform. ---- */

let meter: {
  stream: MediaStream;
  context: AudioContext;
  timer: ReturnType<typeof setInterval>;
} | null = null;

async function startMeter() {
  if (meter || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 8);
      // Same -2..10 scale the native recognizer reports.
      emit({ type: 'volume', value: level * 12 - 2 });
    }, 100);
    meter = { stream, context, timer };
  } catch {
    /* No meter; recognition still works. */
  }
}

function stopMeter() {
  if (!meter) return;
  clearInterval(meter.timer);
  for (const track of meter.stream.getTracks()) track.stop();
  void meter.context.close().catch(() => undefined);
  meter = null;
}

/* ---- Recognition sessions. ---- */

let current: Recognition | null = null;
/** Bumped on every start/abort, so events from a superseded session are ignored. */
let session = 0;

function transcriptOf(results: RecognitionResultList) {
  let text = '';
  let allFinal = results.length > 0;
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    text += result[0]?.transcript ?? '';
    if (!result.isFinal) allFinal = false;
  }
  return { transcript: text.trim(), isFinal: allFinal };
}

function run(Recognizer: RecognitionConstructor, lang: string, local: boolean, id: number) {
  const recognition = new Recognizer();
  recognition.lang = lang;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;
  if (local) recognition.processLocally = true;

  let retryLocally = false;

  recognition.onstart = () => {
    if (id !== session) return;
    emit({ type: 'start' });
    void startMeter();
  };
  recognition.onresult = (event) => {
    if (id !== session) return;
    emit({ type: 'result', ...transcriptOf(event.results) });
  };
  recognition.onnomatch = () => {
    if (id === session) emit({ type: 'nomatch' });
  };
  recognition.onerror = (event) => {
    if (id !== session) return;
    if (event.error === 'aborted') return;
    if (event.error === 'no-speech') {
      emit({ type: 'nomatch' });
      return;
    }
    if (
      !local &&
      CLOUD_UNAVAILABLE.has(event.error) &&
      typeof Recognizer.available === 'function'
    ) {
      retryLocally = true;
      return;
    }
    emit({ type: 'error', code: event.error, message: event.message ?? '' });
  };
  recognition.onend = () => {
    if (id !== session) return;
    stopMeter();
    if (retryLocally) {
      void startLocal(Recognizer, lang, id);
      return;
    }
    current = null;
    emit({ type: 'end' });
  };

  current = recognition;
  try {
    recognition.start();
  } catch (error) {
    current = null;
    emit({ type: 'error', code: 'start-failed', message: String(error) });
  }
}

/** Switches to the on-device recognizer, installing its language pack if needed. */
async function startLocal(Recognizer: RecognitionConstructor, lang: string, id: number) {
  let status = await localStatus(Recognizer, lang);
  if (id !== session) return;

  if ((status === 'downloadable' || status === 'downloading') && Recognizer.install) {
    emit({ type: 'preparing' });
    // Browsers without Google's component updater (Arc, Brave) accept the
    // install request and then never finish it, so give up after a while.
    const installed = await Promise.race([
      Recognizer.install({ langs: [lang], processLocally: true }).catch(() => false),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), INSTALL_TIMEOUT_MS)),
    ]);
    if (id !== session) return;
    status = installed ? 'available' : 'unavailable';
  }

  if (status !== 'available') {
    current = null;
    emit({ type: 'error', code: 'browser-unsupported', message: lang });
    emit({ type: 'end' });
    return;
  }
  run(Recognizer, lang, true, id);
}

export function isSpeechRecognitionAvailable(): boolean {
  return recognitionClass() !== null;
}

export function supportsOnDeviceRecognition(): boolean {
  return typeof recognitionClass()?.available === 'function';
}

/** The capture screen asks for the mic itself; the browser has no separate speech permission. */
export async function requestSpeechPermissions(): Promise<boolean> {
  return recognitionClass() !== null;
}

export async function getSpeechPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    if (status.state === 'granted') return 'granted';
    return status.state === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'undetermined';
  }
}

export function startListening(options: StartOptions): boolean {
  const Recognizer = recognitionClass();
  if (!Recognizer) return false;

  current?.abort();
  stopMeter();
  const id = ++session;
  const lang = recognizerLocale(options.language);

  // Prefer the on-device recognizer when its language pack is already there.
  // Otherwise use the cloud one, and fall back to on-device (installing the
  // pack) only if this browser turns out to have no cloud service. The
  // on-device-only privacy setting cannot be honoured strictly here — a
  // browser without the pack would have no voice input at all.
  void localStatus(Recognizer, lang).then((status) => {
    if (id !== session) return;
    run(Recognizer, lang, status === 'available', id);
  });
  return true;
}

export function stopListening() {
  try {
    current?.stop();
  } catch {
    /* already stopped */
  }
}

export function abortListening() {
  session++;
  try {
    current?.abort();
  } catch {
    /* already stopped */
  }
  current = null;
  stopMeter();
}

export function subscribe(handler: (event: SttEvent) => void): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}
