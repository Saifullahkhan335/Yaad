# The parse proxy

Yaad's cloud parse step is optional. When it is configured, the app POSTs a transcript to a
backend **you** control, and that backend calls the Anthropic API with a key that never
leaves your server.

This is the only shape that is safe to ship. `EXPO_PUBLIC_ANTHROPIC_API_KEY` exists for
local development and puts the key in the JS bundle, where anyone who downloads the app can
read it.

## The contract

```
POST /parse
{
  "transcript": "har jumeraat ko bijli ka bill yaad dilana",
  "now": "2026-09-22T14:00:00+05:00",
  "relativeTimes": { "morning": 540, "afternoon": 840, "evening": 1080, "night": 1260, "subah": 480 }
}
```

The response must be the JSON object described by `llmContract.schema`, exported from
`src/core/parse/llm.ts`. Import it rather than retyping it — the app validates against the
same shape, and the system prompt that teaches the model Urdu recurrence and clock idiom is
exported alongside it as `llmContract.buildSystemPrompt`.

Yaad gives the request 8 seconds. A timeout, a non-2xx, or malformed JSON is not an error
the user ever sees — the offline parser already produced a result and it is used instead.

## A minimal implementation

```ts
// server.ts — Node 20+, `npm i @anthropic-ai/sdk express`
import Anthropic from '@anthropic-ai/sdk';
import express from 'express';

// Import the exact prompt and schema the app expects.
import { llmContract } from './src/core/parse/llm';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
const app = express();
app.use(express.json());

app.post('/parse', async (req, res) => {
  const { transcript, now, relativeTimes } = req.body ?? {};
  if (typeof transcript !== 'string' || !transcript.trim()) {
    return res.status(400).json({ error: 'transcript is required' });
  }

  try {
    const response = await client.messages.create({
      model: llmContract.model, // claude-opus-5
      max_tokens: 2000,
      system: llmContract.buildSystemPrompt({
        now: new Date(now ?? Date.now()),
        relativeTimes,
      }),
      output_config: {
        // Low effort: this is a short, well-specified extraction, and capture
        // latency matters more here than deliberation.
        effort: 'low',
        format: { type: 'json_schema', schema: llmContract.schema },
      },
      messages: [{ role: 'user', content: transcript }],
    });

    if (response.stop_reason === 'refusal') {
      return res.status(422).json({ error: 'refused' });
    }

    const text = response.content.find((block) => block.type === 'text');
    if (!text || text.type !== 'text') {
      return res.status(502).json({ error: 'empty' });
    }

    res.json(JSON.parse(text.text));
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: 'rate limited' });
    }
    if (error instanceof Anthropic.APIError) {
      return res.status(502).json({ error: `upstream ${error.status}` });
    }
    res.status(500).json({ error: 'parse failed' });
  }
});

app.listen(8787);
```

Then point the app at it:

```bash
EXPO_PUBLIC_PARSE_PROXY_URL=http://localhost:8787/parse
```

## Things worth doing before this is production

- **Authenticate the endpoint.** As written, anyone who finds the URL can spend your
  tokens. Put it behind your existing auth, or at minimum a per-install token.
- **Rate limit per user**, not just globally.
- **Do not log transcripts.** They are reminders — medical appointments, money, family. If
  you must log for debugging, log the parse _result shape_, not the input.
- **Keep the 8-second budget in mind.** The app gives up and falls back to the on-device
  parser after that, which is the correct behaviour but wastes the call.
