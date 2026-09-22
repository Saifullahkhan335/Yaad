import type { LanguageTag, Priority, RepeatRule, Weekday } from '@/core/models/types';
import { isUrduScript, normalizeDigits } from '@/core/search/transliterate';
import { addDays, startOfDay, withMinutesFromMidnight } from '@/core/util/time';

import {
  CLOCK_MODIFIER_INDEX,
  DAY_PART_INDEX,
  EVERY_WORDS,
  FIXED_TIME_INDEX,
  FREQUENCY_INDEX,
  MONTH_INDEX,
  NOTE_MARKERS,
  NUMBER_INDEX,
  OCLOCK_WORDS,
  PERSON_POSTPOSITIONS,
  PERSON_VERBS,
  PLACE_PREPOSITIONS,
  PLACE_WORDS,
  PRIORITY_INDEX,
  RELATIVE_DAY_INDEX,
  REMINDER_MARKERS,
  UNIT_INDEX,
  WEEKDAY_INDEX,
  WEEKDAYS_PHRASE,
  type DayPart,
} from './lexicon';
import { computeNeedsReview, type ParseContext, type ParsedCapture } from './types';

type Token = {
  /** As spoken, used to rebuild the title. */
  raw: string;
  /** Lowercased, digits westernised, punctuation stripped. */
  norm: string;
  consumed: boolean;
};

const PUNCTUATION = /[.,!?;:"'`()[\]{}،؟۔]/g;

/** Skipped when looking back from a place word to its preposition. */
const DETERMINERS = ['the', 'a', 'an', 'my', 'our', 'apne', 'apni'];

function tokenize(text: string): Token[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({
      raw,
      norm: normalizeDigits(raw).toLowerCase().replace(PUNCTUATION, ''),
      consumed: false,
    }));
}

function consume(tokens: Token[], from: number, count: number) {
  for (let i = from; i < from + count && i < tokens.length; i += 1) tokens[i].consumed = true;
}

/* ------------------------------------------------------------------ language */

const ROMAN_URDU_MARKERS = new Set([
  'ko',
  'ka',
  'ki',
  'ke',
  'har',
  'mujhe',
  'mujhay',
  'yaad',
  'karna',
  'karo',
  'dilana',
  'hai',
  'hain',
  'kal',
  'aaj',
  'baje',
  'subah',
  'shaam',
  'raat',
  'roz',
  'rozana',
  'hafte',
  'mahine',
  'jana',
  'lena',
  'dena',
  'se',
  'mein',
  'par',
  'wala',
  'wali',
]);

export function detectLanguage(text: string, tokens: Token[]): LanguageTag {
  const hasScript = isUrduScript(text);
  const latinTokens = tokens.filter((t) => /[a-z]/.test(t.norm));
  const romanHits = latinTokens.filter((t) => ROMAN_URDU_MARKERS.has(t.norm)).length;

  if (hasScript && latinTokens.length > 0) return 'mixed';
  if (hasScript) return 'ur';
  if (romanHits > 0 && romanHits < latinTokens.length && latinTokens.length - romanHits > 1) {
    // Roman Urdu grammar carrying English content words.
    return 'mixed';
  }
  if (romanHits > 0) return 'roman';
  return 'en';
}

/* ------------------------------------------------------------------- clock */

type Clock = {
  hour: number;
  minute: number;
  /** True when am/pm or a 24-hour reading was stated outright. */
  meridiemKnown: boolean;
  tokensUsed: number;
};

function readClock(tokens: Token[], i: number): Clock | undefined {
  const t = tokens[i];
  if (!t || t.consumed) return undefined;
  const next = tokens[i + 1];
  const nextNorm = next?.norm ?? '';

  // ڈیڑھ / ڈھائی — whole times named by one word.
  const fixed = FIXED_TIME_INDEX.get(t.norm);
  if (fixed !== undefined) {
    const used = OCLOCK_WORDS.includes(nextNorm) ? 2 : 1;
    return {
      hour: Math.floor(fixed / 60),
      minute: fixed % 60,
      meridiemKnown: false,
      tokensUsed: used,
    };
  }

  // ساڑھے / سوا / پونے + number
  const modifier = CLOCK_MODIFIER_INDEX.get(t.norm);
  if (modifier !== undefined && next) {
    const base = NUMBER_INDEX.get(next.norm) ?? numericValue(next.norm);
    if (base !== undefined && base >= 1 && base <= 12) {
      const after = tokens[i + 2];
      const used = OCLOCK_WORDS.includes(after?.norm ?? '') ? 3 : 2;
      if (modifier === -15) {
        // paune paanch = a quarter to five
        const hour = base === 1 ? 12 : base - 1;
        return { hour, minute: 45, meridiemKnown: false, tokensUsed: used };
      }
      return { hour: base, minute: modifier, meridiemKnown: false, tokensUsed: used };
    }
  }

  // 17:00 / 5:30pm / 5.30
  const withMinutes = t.norm.match(/^(\d{1,2})[:.](\d{2})(am|pm)?$/);
  if (withMinutes) {
    let hour = Number(withMinutes[1]);
    const minute = Number(withMinutes[2]);
    if (minute > 59) return undefined;
    const suffix =
      withMinutes[3] ?? (nextNorm === 'am' || nextNorm === 'pm' ? nextNorm : undefined);
    const used = withMinutes[3] ? 1 : suffix ? 2 : 1;
    if (suffix === 'pm' && hour < 12) hour += 12;
    if (suffix === 'am' && hour === 12) hour = 0;
    return { hour, minute, meridiemKnown: Boolean(suffix) || hour > 12, tokensUsed: used };
  }

  // 5pm
  const compact = t.norm.match(/^(\d{1,2})(am|pm)$/);
  if (compact) {
    let hour = Number(compact[1]);
    if (compact[2] === 'pm' && hour < 12) hour += 12;
    if (compact[2] === 'am' && hour === 12) hour = 0;
    return { hour, minute: 0, meridiemKnown: true, tokensUsed: 1 };
  }

  // A bare number, or an Urdu numeral word, optionally followed by baje/am/pm.
  const bare = NUMBER_INDEX.get(t.norm) ?? numericValue(t.norm);
  if (bare !== undefined && bare >= 0 && bare <= 23) {
    const suffix = nextNorm === 'am' || nextNorm === 'pm' ? nextNorm : undefined;
    const oclock = OCLOCK_WORDS.includes(nextNorm);
    if (!suffix && !oclock && !isTimeAnchored(tokens, i)) return undefined;
    let hour = bare;
    if (suffix === 'pm' && hour < 12) hour += 12;
    if (suffix === 'am' && hour === 12) hour = 0;
    return {
      hour,
      minute: 0,
      meridiemKnown: Boolean(suffix) || bare > 12,
      tokensUsed: suffix || oclock ? 2 : 1,
    };
  }

  return undefined;
}

function numericValue(norm: string): number | undefined {
  return /^\d{1,2}$/.test(norm) ? Number(norm) : undefined;
}

/** A bare number only reads as a clock time when something anchors it. */
function isTimeAnchored(tokens: Token[], i: number): boolean {
  const prev = tokens[i - 1]?.norm ?? '';
  return prev === 'at' || prev === 'by' || prev === 'around' || DAY_PART_INDEX.has(prev);
}

const DAY_PART_MERIDIEM: Record<DayPart, 'am' | 'pm'> = {
  subah: 'am',
  morning: 'am',
  afternoon: 'pm',
  evening: 'pm',
  night: 'pm',
};

/* --------------------------------------------------------------- recurrence */

type RecurrenceHit = {
  rule: RepeatRule;
  confidence: number;
  /** Weekday named inside the rule, reused to anchor the first due date. */
  weekday?: Weekday;
};

function readRecurrence(tokens: Token[]): RecurrenceHit | undefined {
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.consumed) continue;

    if (WEEKDAYS_PHRASE.includes(t.norm)) {
      consume(tokens, i, 1);
      return {
        rule: { frequency: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] },
        confidence: 0.92,
      };
    }

    if (!EVERY_WORDS.includes(t.norm)) continue;

    const a = tokens[i + 1];
    const b = tokens[i + 2];
    if (!a) continue;

    // har jumeraat / every Thursday
    const weekday = WEEKDAY_INDEX.get(a.norm);
    if (weekday !== undefined && FREQUENCY_INDEX.get(a.norm) === undefined) {
      // "ko" after the weekday belongs to the recurrence phrase, not a person.
      const trailing = PERSON_POSTPOSITIONS.includes(b?.norm ?? '') ? 3 : 2;
      consume(tokens, i, trailing);
      return {
        rule: { frequency: 'weekly', interval: 1, weekdays: [weekday] },
        confidence: 0.95,
        weekday,
      };
    }

    // har roz / every week / har mahine
    const frequency = FREQUENCY_INDEX.get(a.norm) ?? UNIT_INDEX.get(a.norm);
    if (frequency) {
      consume(tokens, i, 2);
      return { rule: { frequency, interval: 1 }, confidence: 0.9 };
    }

    // every 2 weeks / har 3 din
    const count = NUMBER_INDEX.get(a.norm) ?? numericValue(a.norm);
    if (count !== undefined && b) {
      const unit = UNIT_INDEX.get(b.norm) ?? FREQUENCY_INDEX.get(b.norm);
      if (unit) {
        consume(tokens, i, 3);
        return { rule: { frequency: unit, interval: Math.max(1, count) }, confidence: 0.88 };
      }
    }

    // every other day / har dusre din
    if (a.norm === 'other' || a.norm === 'dusre' || a.norm === 'doosre' || a.norm === 'دوسرے') {
      const unit = b ? (UNIT_INDEX.get(b.norm) ?? FREQUENCY_INDEX.get(b.norm)) : undefined;
      if (unit) {
        consume(tokens, i, 3);
        return { rule: { frequency: unit, interval: 2 }, confidence: 0.85 };
      }
    }
  }

  // Bare "daily" / "rozana" with no "every" in front.
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.consumed) continue;
    if (t.norm === 'daily' || t.norm === 'rozana' || t.norm === 'rozaana' || t.norm === 'روزانہ') {
      consume(tokens, i, 1);
      return { rule: { frequency: 'daily', interval: 1 }, confidence: 0.88 };
    }
  }

  return undefined;
}

/* --------------------------------------------------------------------- date */

type DateHit = { date: Date; confidence: number; explicitTime: boolean };

function nextWeekday(from: Date, weekday: Weekday): Date {
  const start = startOfDay(from);
  const diff = (weekday - start.getDay() + 7) % 7;
  return addDays(start, diff === 0 ? 7 : diff);
}

function readDate(tokens: Token[], now: Date): DateHit | undefined {
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.consumed) continue;

    // today / kal / parson
    const offset = RELATIVE_DAY_INDEX.get(t.norm);
    if (offset !== undefined) {
      consume(tokens, i, 1);
      // Urdu "kal" is both yesterday and tomorrow, so it is never fully certain.
      const isKal = t.norm === 'kal' || t.norm === 'کل';
      return {
        date: addDays(startOfDay(now), offset),
        confidence: isKal ? 0.75 : 0.95,
        explicitTime: false,
      };
    }

    // next week / agle hafte
    if ((t.norm === 'next' || t.norm === 'agle' || t.norm === 'اگلے') && tokens[i + 1]) {
      const unit = UNIT_INDEX.get(tokens[i + 1].norm);
      const weekday = WEEKDAY_INDEX.get(tokens[i + 1].norm);
      if (weekday !== undefined) {
        consume(tokens, i, 2);
        return { date: nextWeekday(now, weekday), confidence: 0.9, explicitTime: false };
      }
      if (unit === 'weekly') {
        consume(tokens, i, 2);
        return { date: addDays(startOfDay(now), 7), confidence: 0.8, explicitTime: false };
      }
      if (unit === 'monthly') {
        consume(tokens, i, 2);
        return { date: addDays(startOfDay(now), 30), confidence: 0.7, explicitTime: false };
      }
    }

    // A weekday on its own means the next one coming up.
    const weekday = WEEKDAY_INDEX.get(t.norm);
    if (weekday !== undefined) {
      const trailing = PERSON_POSTPOSITIONS.includes(tokens[i + 1]?.norm ?? '') ? 2 : 1;
      consume(tokens, i, trailing);
      return { date: nextWeekday(now, weekday), confidence: 0.88, explicitTime: false };
    }

    // 5 march / march 5 / 5th
    const day = numericValue(t.norm.replace(/(st|nd|rd|th)$/, ''));
    const monthAfter = tokens[i + 1] ? MONTH_INDEX.get(tokens[i + 1].norm) : undefined;
    if (day !== undefined && day >= 1 && day <= 31 && monthAfter !== undefined) {
      consume(tokens, i, 2);
      return {
        date: resolveCalendarDate(now, monthAfter, day),
        confidence: 0.95,
        explicitTime: false,
      };
    }
    const month = MONTH_INDEX.get(t.norm);
    const dayAfter = tokens[i + 1]
      ? numericValue(tokens[i + 1].norm.replace(/(st|nd|rd|th)$/, ''))
      : undefined;
    if (month !== undefined && dayAfter !== undefined && dayAfter >= 1 && dayAfter <= 31) {
      consume(tokens, i, 2);
      return {
        date: resolveCalendarDate(now, month, dayAfter),
        confidence: 0.95,
        explicitTime: false,
      };
    }

    // 12/3 or 12-03
    const numeric = t.norm.match(/^(\d{1,2})[/-](\d{1,2})$/);
    if (numeric) {
      const d = Number(numeric[1]);
      const m = Number(numeric[2]) - 1;
      if (d >= 1 && d <= 31 && m >= 0 && m <= 11) {
        consume(tokens, i, 1);
        return { date: resolveCalendarDate(now, m, d), confidence: 0.85, explicitTime: false };
      }
    }
  }
  return undefined;
}

/** Picks this year unless that date has already gone by. */
function resolveCalendarDate(now: Date, month: number, day: number): Date {
  const candidate = startOfDay(new Date(now.getFullYear(), month, day));
  if (candidate.getTime() < startOfDay(now).getTime()) {
    return startOfDay(new Date(now.getFullYear() + 1, month, day));
  }
  return candidate;
}

/* ------------------------------------------------------------------- title */

const LEADING_PHRASES = [
  ['remind', 'me', 'to'],
  ['remind', 'me'],
  ['reminder', 'to'],
  ['remember', 'to'],
  ['note', 'that'],
  ['note', 'to', 'self'],
  ['please'],
  ['pls'],
  ['mujhe'],
  ['mujhay'],
  ['مجھے'],
];

const TRAILING_PHRASES = [
  ['yaad', 'dilana', 'hai'],
  ['yaad', 'dila', 'dena'],
  ['yaad', 'dilana'],
  ['yaad', 'dilaana'],
  ['yaad', 'rakhna'],
  ['yaad', 'karna'],
  ['یاد', 'دلانا', 'ہے'],
  ['یاد', 'دلا', 'دینا'],
  ['یاد', 'دلانا'],
  ['یاد', 'رکھنا'],
  ['karna', 'hai'],
  ['karna'],
  ['کرنا', 'ہے'],
  ['کرنا'],
  ['ہے'],
  ['hai'],
  ['hain'],
  ['ha'],
];

function stripPhrases(words: Token[], phrases: string[][], fromStart: boolean): Token[] {
  let out = words;
  let changed = true;
  while (changed) {
    changed = false;
    for (const phrase of phrases) {
      if (out.length <= phrase.length) continue;
      const slice = fromStart ? out.slice(0, phrase.length) : out.slice(-phrase.length);
      if (slice.every((token, index) => token.norm === phrase[index])) {
        out = fromStart ? out.slice(phrase.length) : out.slice(0, -phrase.length);
        changed = true;
        break;
      }
    }
  }
  return out;
}

function buildTitle(tokens: Token[]): string {
  let remaining = tokens.filter((t) => !t.consumed && t.norm.length > 0);
  remaining = stripPhrases(remaining, LEADING_PHRASES, true);
  remaining = stripPhrases(remaining, TRAILING_PHRASES, false);

  // A dangling preposition left by an extracted time reads badly.
  while (
    remaining.length > 0 &&
    ['at', 'by', 'on', 'around', 'to'].includes(remaining[remaining.length - 1].norm)
  ) {
    remaining = remaining.slice(0, -1);
  }

  const text = remaining
    .map((t) => t.raw)
    .join(' ')
    .replace(PUNCTUATION, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';
  if (isUrduScript(text)) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* -------------------------------------------------------------- the parser */

export function parseWithRules(input: string, ctx: ParseContext): ParsedCapture {
  const transcript = input.trim();
  const tokens = tokenize(transcript);
  const language = detectLanguage(transcript, tokens);

  /* Priority — read before anything consumes the word. */
  let priority: Priority = 'medium';
  let priorityConfidence = 0.3;
  for (let i = 0; i < tokens.length; i += 1) {
    const hit = PRIORITY_INDEX.get(tokens[i].norm);
    if (hit) {
      priority = hit;
      priorityConfidence = 0.85;
      consume(tokens, i, 1);
      break;
    }
  }

  /* Part of day — informs am/pm even when the word sits far from the number. */
  let dayPart: DayPart | undefined;
  let dayPartIndex = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const hit = DAY_PART_INDEX.get(tokens[i].norm);
    if (hit) {
      dayPart = hit;
      dayPartIndex = i;
      break;
    }
  }

  const recurrence = readRecurrence(tokens);

  /* Clock. */
  let clock: Clock | undefined;
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].consumed) continue;
    const hit = readClock(tokens, i);
    if (hit) {
      clock = hit;
      consume(tokens, i, hit.tokensUsed);
      // "at" only existed to introduce the time.
      if (['at', 'by', 'around'].includes(tokens[i - 1]?.norm ?? '')) consume(tokens, i - 1, 1);
      break;
    }
  }

  const dateHit = readDate(tokens, ctx.now);

  /* The part-of-day word is only noise once it has done its job. */
  if (dayPart && dayPartIndex >= 0 && !tokens[dayPartIndex].consumed) {
    const usedForMeridiem = Boolean(clock) && !clock?.meridiemKnown;
    const usedAsTime = !clock;
    if (usedForMeridiem || usedAsTime) consume(tokens, dayPartIndex, 1);
  }

  /* Person. */
  let person: string | undefined;
  let personConfidence = 0;
  for (let i = 1; i < tokens.length; i += 1) {
    if (!PERSON_POSTPOSITIONS.includes(tokens[i].norm)) continue;
    const candidate = tokens[i - 1];
    if (!candidate || candidate.consumed) continue;
    if (WEEKDAY_INDEX.has(candidate.norm) || RELATIVE_DAY_INDEX.has(candidate.norm)) continue;
    if (PLACE_WORDS.includes(candidate.norm)) continue;
    person = candidate.raw.replace(PUNCTUATION, '');
    personConfidence = 0.8;
    break;
  }
  if (!person) {
    for (let i = 0; i < tokens.length - 1; i += 1) {
      if (!PERSON_VERBS.includes(tokens[i].norm)) continue;
      const candidate = tokens[i + 1];
      if (!candidate || candidate.consumed) continue;
      // A capitalised word straight after "call" is almost always a name.
      if (!/^[A-Z][a-z]/.test(candidate.raw)) continue;
      person = candidate.raw.replace(PUNCTUATION, '');
      personConfidence = 0.72;
      break;
    }
  }

  /* Place. "at the office" and "office mein" both count; a determiner may sit
     between the preposition and the place itself. */
  let place: string | undefined;
  let placeConfidence = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    if (!PLACE_WORDS.includes(tokens[i].norm) || tokens[i].consumed) continue;
    const before = [tokens[i - 1]?.norm, tokens[i - 2]?.norm].filter(
      (word): word is string => Boolean(word) && !DETERMINERS.includes(word as string),
    );
    const next = tokens[i + 1]?.norm ?? '';
    if (PLACE_PREPOSITIONS.includes(before[0] ?? '') || PLACE_PREPOSITIONS.includes(next)) {
      place = tokens[i].raw.replace(PUNCTUATION, '');
      placeConfidence = 0.75;
      break;
    }
  }

  /* Reminder or note. */
  const hasReminderMarker = tokens.some((t) => REMINDER_MARKERS.includes(t.norm));
  const hasNoteMarker = tokens.some((t) => NOTE_MARKERS.includes(t.norm));
  const hasWhen = Boolean(clock || dateHit || recurrence);

  let type: 'reminder' | 'note' = 'reminder';
  let typeConfidence = 0.5;
  if (hasNoteMarker && !hasWhen && !hasReminderMarker) {
    type = 'note';
    typeConfidence = 0.88;
  } else if (hasWhen || hasReminderMarker) {
    type = 'reminder';
    typeConfidence = hasWhen && hasReminderMarker ? 0.95 : 0.85;
  } else {
    // Nothing points either way; a bare sentence is more useful as a note than
    // as a reminder with no time, and the review card asks.
    type = 'note';
    typeConfidence = 0.5;
  }

  const title = buildTitle(tokens);

  /* Assemble the due date. */
  const result = assembleDue({ clock, dateHit, dayPart, recurrence, ctx });

  const capture: ParsedCapture = {
    type,
    title,
    dueAt: result.dueAt,
    isAllDay: result.isAllDay,
    timeAmbiguity: result.ambiguity,
    repeatRule: recurrence?.rule,
    person,
    place,
    priority,
    language,
    transcript,
    engine: 'rules',
    confidence: {
      type: typeConfidence,
      title: title.length >= 2 ? 0.9 : 0.35,
      dueAt: result.confidence,
      repeatRule: recurrence?.confidence ?? 0,
      person: personConfidence,
      place: placeConfidence,
      priority: priorityConfidence,
    },
    needsReview: [],
  };
  capture.needsReview = computeNeedsReview(capture);
  return capture;
}

function assembleDue(args: {
  clock?: Clock;
  dateHit?: DateHit;
  dayPart?: DayPart;
  recurrence?: RecurrenceHit;
  ctx: ParseContext;
}): {
  dueAt?: string;
  isAllDay: boolean;
  confidence: number;
  ambiguity?: { hour12: number; minute: number; assumed: 'am' | 'pm' };
} {
  const { clock, dateHit, dayPart, recurrence, ctx } = args;
  const { now, relativeTimes } = ctx;

  // A recurring rule anchors on its own next occurrence when no date was given.
  let baseDate = dateHit?.date;
  if (!baseDate && recurrence?.weekday !== undefined) {
    baseDate = nextWeekday(now, recurrence.weekday);
  }

  let minutes: number | undefined;
  let meridiemKnown = false;
  let ambiguity: { hour12: number; minute: number; assumed: 'am' | 'pm' } | undefined;

  if (clock) {
    let hour = clock.hour;
    meridiemKnown = clock.meridiemKnown;

    if (!meridiemKnown && dayPart) {
      const half = DAY_PART_MERIDIEM[dayPart];
      if (half === 'pm' && hour < 12) hour += 12;
      if (half === 'am' && hour === 12) hour = 0;
      meridiemKnown = true;
    }

    if (!meridiemKnown && hour >= 1 && hour <= 12) {
      // Show the next occurrence but tell the user we are not sure which half
      // of the day they meant — the review card offers both.
      const amDate = withMinutesFromMidnight(baseDate ?? now, hour === 12 ? 0 : hour * 60);
      const pmDate = withMinutesFromMidnight(
        baseDate ?? now,
        hour === 12 ? 12 * 60 : (hour + 12) * 60,
      );
      const assumed: 'am' | 'pm' =
        !baseDate && amDate.getTime() <= now.getTime() && pmDate.getTime() > now.getTime()
          ? 'pm'
          : amDate.getTime() > now.getTime()
            ? 'am'
            : 'pm';
      hour = assumed === 'pm' && hour < 12 ? hour + 12 : hour === 12 && assumed === 'am' ? 0 : hour;
      ambiguity = { hour12: clock.hour, minute: clock.minute, assumed };
    }

    minutes = hour * 60 + clock.minute;
  } else if (dayPart) {
    minutes = relativeTimes[dayPart];
    meridiemKnown = true;
  }

  if (minutes === undefined && !baseDate) {
    // Nothing was said about when. Yaad does not invent a time.
    return { dueAt: undefined, isAllDay: false, confidence: 0 };
  }

  if (minutes === undefined && baseDate) {
    return {
      dueAt: baseDate.toISOString(),
      isAllDay: true,
      confidence: dateHit?.confidence ?? 0.8,
    };
  }

  let due = withMinutesFromMidnight(baseDate ?? now, minutes as number);
  if (!baseDate && due.getTime() <= now.getTime()) {
    // A bare time that has already gone by means the next one.
    due = addDays(due, 1);
  }

  let confidence = 0.9;
  if (ambiguity) confidence = 0.5;
  else if (!dateHit && !recurrence) confidence = 0.78;
  else if (dateHit) confidence = Math.min(0.95, dateHit.confidence + 0.05);

  return { dueAt: due.toISOString(), isAllDay: false, confidence, ambiguity };
}
