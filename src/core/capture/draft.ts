import type { MediaRef } from '@/core/models/types';
import type { ParsedCapture } from '@/core/parse';

/**
 * Hand-off between the capture screen and the review card.
 *
 * A parsed capture carries a transcript, confidences and a repeat rule — far
 * too much to push through route params, and it would show up in the URL bar on
 * web. A module-level draft keeps the navigation clean and is cleared as soon
 * as review consumes it.
 */
type Draft = {
  capture: ParsedCapture;
  audioClip?: MediaRef;
  /** Set when the capture came from a pending (untranscribed) recording. */
  pendingCaptureId?: string;
};

let current: Draft | undefined;

export function setCaptureDraft(draft: Draft) {
  current = draft;
}

export function takeCaptureDraft(): Draft | undefined {
  return current;
}

export function clearCaptureDraft() {
  current = undefined;
}
