import type { Frequency, Weekday } from '@/core/models/types';
import { localIso, minutesToClock } from '@/core/util/time';

import { computeNeedsReview, type ParseContext, type ParsedCapture } from './types';

/**
 * The cloud parse step.
 *
 * Two transports, in order of preference:
 *
 * 1. `EXPO_PUBLIC_PARSE_PROXY_URL` — the app posts the transcript to a backend
 *    you control, which holds the Anthropic key. This is the only shape that is
 *    safe to ship: anything bundled into a mobile binary is readable by anyone
 *    who downloads it.
 * 2. `EXPO_PUBLIC_ANTHROPIC_API_KEY` — a direct call, for local development
 *    only. The key ends up in the JS bundle, so never use it for a release.
 *
 * With neither set, Yaad uses the offline rule parser and nothing breaks.
 */

const PROXY_URL = process.env.EXPO_PUBLIC_PARSE_PROXY_URL;
const DIRECT_KEY = process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY;
const MODEL = 'claude-opus-5';
const TIMEOUT_MS = 8000;

export function llmTransport(): 'proxy' | 'direct' | 'none' {
  if (PROXY_URL) return 'proxy';
  if (DIRECT_KEY) return 'direct';
  return 'none';
}

export function isLlmConfigured(): boolean {
  return llmTransport() !== 'none';
}

/** Mirrors `ParsedCapture` closely enough to map across in one step. */
const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['reminder', 'note'] },
    title: { type: 'string', description: 'Short imperative title in the language spoken.' },
    body: {
      type: ['string', 'null'],
      description: 'Extra detail that does not belong in the title.',
    },
    dueAt: {
      type: ['string', 'null'],
      description:
        'ISO-8601 with the local offset. Null when no date or time was stated — never invent one.',
    },
    isAllDay: { type: 'boolean', description: 'True when a day was given but no clock time.' },
    timeAmbiguous: {
      type: 'boolean',
      description: 'True when a bare clock hour was given and AM/PM was never stated.',
    },
    repeat: {
      type: ['object', 'null'],
      properties: {
        frequency: { type: 'string', enum: ['daily', 'weekly', 'monthly', 'yearly'] },
        interval: { type: 'integer', minimum: 1 },
        weekdays: {
          type: ['array', 'null'],
          items: { type: 'integer', minimum: 0, maximum: 6 },
          description: '0 = Sunday. Only for weekly.',
        },
        dayOfMonth: { type: ['integer', 'null'], minimum: 1, maximum: 31 },
      },
      required: ['frequency', 'interval', 'weekdays', 'dayOfMonth'],
      additionalProperties: false,
    },
    person: { type: ['string', 'null'] },
    place: { type: ['string', 'null'] },
    priority: { type: 'string', enum: ['low', 'medium', 'high'] },
    language: { type: 'string', enum: ['en', 'ur', 'roman', 'mixed'] },
    confidence: {
      type: 'object',
      properties: {
        type: { type: 'number', minimum: 0, maximum: 1 },
        title: { type: 'number', minimum: 0, maximum: 1 },
        dueAt: { type: 'number', minimum: 0, maximum: 1 },
        repeatRule: { type: 'number', minimum: 0, maximum: 1 },
        person: { type: 'number', minimum: 0, maximum: 1 },
        place: { type: 'number', minimum: 0, maximum: 1 },
        priority: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: ['type', 'title', 'dueAt', 'repeatRule', 'person', 'place', 'priority'],
      additionalProperties: false,
    },
  },
  required: [
    'type',
    'title',
    'body',
    'dueAt',
    'isAllDay',
    'timeAmbiguous',
    'repeat',
    'person',
    'place',
    'priority',
    'language',
    'confidence',
  ],
  additionalProperties: false,
} as const;

function buildSystemPrompt(ctx: ParseContext): string {
  const { relativeTimes } = ctx;
  return [
    'You turn one spoken sentence into a structured reminder or note for Yaad, a bilingual',
    'English/Urdu reminders app. The speaker may use English, Urdu script, Roman Urdu, or all',
    'three in one sentence.',
    '',
    `The current local time is ${localIso(ctx.now)}. Resolve every relative expression against it.`,
    '',
    'Rules:',
    `- Relative words resolve to these times: morning ${minutesToClock(relativeTimes.morning)},`,
    `  afternoon ${minutesToClock(relativeTimes.afternoon)}, evening ${minutesToClock(relativeTimes.evening)},`,
    `  night ${minutesToClock(relativeTimes.night)}, "subah"/صبح ${minutesToClock(relativeTimes.subah)}.`,
    '- "kal"/کل means tomorrow in this app. "parson"/پرسوں means the day after tomorrow.',
    '- Urdu recurrence: "har roz"/ہر روز = daily, "har jumeraat"/ہر جمعرات = every Thursday,',
    '  "har hafte"/ہر ہفتے = weekly, "har mahine"/ہر مہینے = monthly, "rozana"/روزانہ = daily.',
    '- Urdu clock idiom: "sarhe paanch" = 5:30, "sawa paanch" = 5:15, "paune paanch" = 4:45,',
    '  "derh" = 1:30, "dhai" = 2:30, "baje"/بجے = o\'clock.',
    '- Never invent a time. If no date or time was stated, dueAt must be null and its confidence 0.',
    '- If a bare hour was given with no AM/PM and no part-of-day word, set timeAmbiguous to true,',
    '  put the next future occurrence in dueAt, and set the dueAt confidence at or below 0.5.',
    '- If a clock time was given with no date, use today when it is still ahead, otherwise tomorrow.',
    '- Keep the title in the language and script the speaker used. Strip only the reminder wrapper',
    '  ("remind me to", "mujhe … yaad dilana") — keep the actual content untouched.',
    '- Confidence is per field: 1.0 for something stated outright, around 0.5 for a real guess,',
    '  0 for a field you did not find. Be honest; a low score sends the field back to the user.',
    '- Choose "note" only when nothing about the sentence points at a time or a repeat.',
  ].join('\n');
}

type RawOutput = {
  type: 'reminder' | 'note';
  title: string;
  body: string | null;
  dueAt: string | null;
  isAllDay: boolean;
  timeAmbiguous: boolean;
  repeat: {
    frequency: Frequency;
    interval: number;
    weekdays: number[] | null;
    dayOfMonth: number | null;
  } | null;
  person: string | null;
  place: string | null;
  priority: 'low' | 'medium' | 'high';
  language: 'en' | 'ur' | 'roman' | 'mixed';
  confidence: ParsedCapture['confidence'];
};

function toCapture(raw: RawOutput, transcript: string): ParsedCapture {
  const due = raw.dueAt ? new Date(raw.dueAt) : undefined;
  const validDue = due && !Number.isNaN(due.getTime()) ? due : undefined;

  const capture: ParsedCapture = {
    type: raw.type,
    title: raw.title.trim(),
    body: raw.body?.trim() || undefined,
    dueAt: validDue?.toISOString(),
    isAllDay: Boolean(raw.isAllDay),
    timeAmbiguity:
      raw.timeAmbiguous && validDue
        ? {
            hour12: validDue.getHours() % 12 === 0 ? 12 : validDue.getHours() % 12,
            minute: validDue.getMinutes(),
            assumed: validDue.getHours() >= 12 ? 'pm' : 'am',
          }
        : undefined,
    repeatRule: raw.repeat
      ? {
          frequency: raw.repeat.frequency,
          interval: Math.max(1, raw.repeat.interval),
          weekdays: raw.repeat.weekdays?.length
            ? (raw.repeat.weekdays.filter((d) => d >= 0 && d <= 6) as Weekday[])
            : undefined,
          dayOfMonth: raw.repeat.dayOfMonth ?? undefined,
        }
      : undefined,
    person: raw.person?.trim() || undefined,
    place: raw.place?.trim() || undefined,
    priority: raw.priority,
    language: raw.language,
    transcript,
    engine: 'llm',
    confidence: raw.confidence,
    needsReview: [],
  };
  capture.needsReview = computeNeedsReview(capture);
  return capture;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('parse-timeout')), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

async function callProxy(transcript: string, ctx: ParseContext): Promise<RawOutput> {
  const response = await fetch(PROXY_URL as string, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      transcript,
      now: localIso(ctx.now),
      relativeTimes: ctx.relativeTimes,
    }),
  });
  if (!response.ok) throw new Error(`parse-proxy-${response.status}`);
  return (await response.json()) as RawOutput;
}

async function callAnthropicDirect(transcript: string, ctx: ParseContext): Promise<RawOutput> {
  // Imported lazily so the SDK never loads in builds that use the proxy.
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: DIRECT_KEY, dangerouslyAllowBrowser: true });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2000,
    system: buildSystemPrompt(ctx),
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> },
    },
    messages: [{ role: 'user', content: transcript }],
  });

  if (response.stop_reason === 'refusal') throw new Error('parse-refused');

  const text = response.content.find((block) => block.type === 'text');
  if (!text || text.type !== 'text') throw new Error('parse-empty');
  return JSON.parse(text.text) as RawOutput;
}

/**
 * Returns `undefined` rather than throwing: a failed cloud parse is never fatal,
 * the caller already holds a rule-based result.
 */
export async function parseWithLlm(
  transcript: string,
  ctx: ParseContext,
): Promise<ParsedCapture | undefined> {
  const transport = llmTransport();
  if (transport === 'none') return undefined;

  try {
    const raw = await withTimeout(
      transport === 'proxy' ? callProxy(transcript, ctx) : callAnthropicDirect(transcript, ctx),
      TIMEOUT_MS,
    );
    if (!raw || typeof raw.title !== 'string') return undefined;
    return toCapture(raw, transcript);
  } catch {
    return undefined;
  }
}

/** Exported so a proxy implementation can reuse the exact prompt and schema. */
export const llmContract = { model: MODEL, schema: OUTPUT_SCHEMA, buildSystemPrompt };
