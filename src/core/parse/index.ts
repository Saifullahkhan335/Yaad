import { isLlmConfigured, parseWithLlm } from './llm';
import { parseWithRules } from './rules';
import { computeNeedsReview, type ParseContext, type ParsedCapture } from './types';

export { LOW_CONFIDENCE } from './types';
export type { ParseContext, ParsedCapture } from './types';
export { isLlmConfigured, llmTransport, llmContract } from './llm';
export { parseWithRules, detectLanguage } from './rules';

/**
 * Takes the better of the two parses.
 *
 * The rule engine runs first and always produces a result, so capture never
 * waits on the network. When a cloud parse is configured and answers in time,
 * its fields win where it is more certain, and the rule result backfills
 * anything it left empty.
 */
export async function parseCapture(
  transcript: string,
  ctx: ParseContext,
  options: { allowLlm?: boolean } = {},
): Promise<ParsedCapture> {
  const local = parseWithRules(transcript, ctx);
  if (options.allowLlm === false || !isLlmConfigured()) return local;

  const remote = await parseWithLlm(transcript, ctx);
  if (!remote) return local;
  return merge(local, remote);
}

function pick<T>(
  a: { value: T | undefined; confidence: number },
  b: { value: T | undefined; confidence: number },
): { value: T | undefined; confidence: number } {
  if (a.value === undefined) return b;
  if (b.value === undefined) return a;
  return b.confidence > a.confidence ? b : a;
}

function merge(local: ParsedCapture, remote: ParsedCapture): ParsedCapture {
  const title = pick(
    { value: local.title || undefined, confidence: local.confidence.title },
    { value: remote.title || undefined, confidence: remote.confidence.title },
  );
  const due = pick(
    { value: local.dueAt, confidence: local.confidence.dueAt },
    { value: remote.dueAt, confidence: remote.confidence.dueAt },
  );
  const repeat = pick(
    { value: local.repeatRule, confidence: local.confidence.repeatRule },
    { value: remote.repeatRule, confidence: remote.confidence.repeatRule },
  );
  const person = pick(
    { value: local.person, confidence: local.confidence.person },
    { value: remote.person, confidence: remote.confidence.person },
  );
  const place = pick(
    { value: local.place, confidence: local.confidence.place },
    { value: remote.place, confidence: remote.confidence.place },
  );

  const useRemoteType = remote.confidence.type >= local.confidence.type;
  const dueFromRemote = due.value === remote.dueAt && remote.dueAt !== undefined;

  const merged: ParsedCapture = {
    type: useRemoteType ? remote.type : local.type,
    title: title.value ?? '',
    body: remote.body ?? local.body,
    dueAt: due.value,
    isAllDay: dueFromRemote ? remote.isAllDay : local.isAllDay,
    timeAmbiguity: dueFromRemote ? remote.timeAmbiguity : local.timeAmbiguity,
    repeatRule: repeat.value,
    person: person.value,
    place: place.value,
    priority:
      remote.confidence.priority >= local.confidence.priority ? remote.priority : local.priority,
    language: remote.language ?? local.language,
    transcript: local.transcript,
    engine: 'llm',
    confidence: {
      type: Math.max(local.confidence.type, remote.confidence.type),
      title: title.confidence,
      dueAt: due.confidence,
      repeatRule: repeat.confidence,
      person: person.confidence,
      place: place.confidence,
      priority: Math.max(local.confidence.priority, remote.confidence.priority),
    },
    needsReview: [],
  };
  merged.needsReview = computeNeedsReview(merged);
  return merged;
}
