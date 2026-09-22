import type { LanguageTag, Priority, RelativeTimeDefaults, RepeatRule } from '@/core/models/types';

/** Anything at or below this needs the user's eye before it is saved. */
export const LOW_CONFIDENCE = 0.6;

/** A bare clock reading whose half of the day was never stated. */
export type TimeAmbiguity = {
  hour12: number;
  minute: number;
  /** The interpretation the parser is currently showing. */
  assumed: 'am' | 'pm';
};

export type ParsedCapture = {
  type: 'reminder' | 'note';
  title: string;
  /** Free text that did not belong in the title, e.g. a trailing aside. */
  body?: string;
  dueAt?: string;
  /** A day was stated but no time — the row reads "Anytime". */
  isAllDay: boolean;
  timeAmbiguity?: TimeAmbiguity;
  repeatRule?: RepeatRule;
  person?: string;
  place?: string;
  priority: Priority;
  language: LanguageTag;
  transcript: string;
  confidence: {
    type: number;
    title: number;
    dueAt: number;
    repeatRule: number;
    person: number;
    place: number;
    priority: number;
  };
  /** Which engine produced this, surfaced in the review card for transparency. */
  engine: 'rules' | 'llm';
  /** Field names that fell below `LOW_CONFIDENCE`. */
  needsReview: string[];
};

export type ParseContext = {
  now: Date;
  relativeTimes: RelativeTimeDefaults;
};

export function computeNeedsReview(capture: ParsedCapture): string[] {
  const flagged: string[] = [];
  const c = capture.confidence;
  if (c.title <= LOW_CONFIDENCE) flagged.push('title');
  if (capture.type === 'reminder') {
    // "Someday" is a deliberate answer, not a low-confidence one; an ambiguous
    // clock reading always is.
    if (capture.dueAt && c.dueAt <= LOW_CONFIDENCE) flagged.push('dueAt');
    if (capture.timeAmbiguity) flagged.push('dueAt');
    if (capture.repeatRule && c.repeatRule <= LOW_CONFIDENCE) flagged.push('repeatRule');
  }
  if (c.type <= LOW_CONFIDENCE) flagged.push('type');
  return Array.from(new Set(flagged));
}
