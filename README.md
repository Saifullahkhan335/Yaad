# Yaad — یاد

A voice-first, bilingual (English + Urdu) reminders and notes app.

Speak or type in **English, Urdu script, or Roman Urdu** — including all three in one
sentence — and Yaad works out what you meant: the action, the date, the time, whether it
repeats, who it involves and where. Notes and reminders are two views of the same thing: a
note can gain a due date, a reminder can carry a note.

```
"har jumeraat ko bijli ka bill yaad dilana"
  → reminder · "Bijli ka bill" · every Thursday · weekly
```

---

## 1. Framework and key libraries

**React Native + Expo (SDK 57), TypeScript, Expo Router.**

One codebase for iOS and Android, with a managed native layer so the whole app is
configured from `app.json` rather than hand-edited Xcode and Gradle projects. Expo also
supplies first-party modules for almost everything this app needs — audio, speech, local
notifications, SQLite, localization — which keeps the dependency surface small.

| Concern       | Choice                                                          | Why                                                                                                     |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Navigation    | `expo-router`                                                   | File-based routes; the mic is a modal reachable from every screen                                       |
| Local store   | `expo-sqlite`                                                   | Real queries and durable writes; the app must work with no network                                      |
| Speech → text | `expo-speech-recognition`                                       | On-device recognizer where available, `ur-PK` supported, interim results + volume for the live waveform |
| Text → speech | `expo-speech`                                                   | Urdu readback, with a device-voice lookup and a graceful hide when none exists                          |
| Audio capture | `expo-audio`                                                    | Voice clips, and a safety net recording while speech recognition runs                                   |
| Notifications | `expo-notifications`                                            | Local scheduling with inline Done / Snooze / Open / quick-note actions                                  |
| Cloud parse   | `@anthropic-ai/sdk` (optional)                                  | Strict-JSON structured output for mixed-language sentences                                              |
| Typography    | `@expo-google-fonts/noto-nastaliq-urdu`, `...noto-naskh-arabic` | A real Urdu face — Nastaliq for display, Naskh for reading                                              |
| Motion        | `react-native-reanimated`                                       | The waveform and the review card assembling                                                             |

**Deliberately not used:** no i18n library (a 60-line typed translator gives compile-time
key checking and no runtime cost), no state library (one reducer + context is enough at
this size), no date library (the date maths here is small and specific).

### Two decisions worth explaining

**RTL is done in software, not through `I18nManager`.** `I18nManager.forceRTL` requires a
native reload, is reset by Expo Go every time the launcher opens, and flips the layout for
the entire process rather than for the current UI language. Every directional style
therefore goes through helpers in `src/design/rtl.ts` that take a logical direction and
return physical values. The Urdu UI mirrors instantly, is testable in Expo Go, and the
centre mic stays centred. Text alignment goes further: `src/components/primitives/text.tsx`
picks font and direction from the **script of each string**, so an Urdu title inside the
English UI still renders right-to-left in Naskh, and an English title inside the Urdu UI
stays left-to-right in the Latin face.

**Parsing runs offline first.** A rule-based bilingual parser (`src/core/parse/rules.ts`)
always produces a result immediately, so capture never waits on a network round trip. When
a cloud parse is configured _and_ answers within 8 seconds, the two results are merged
field by field, each field going to whichever engine was more confident about it. With no
API key configured at all, the app is fully functional.

---

## 2. Running it

```bash
npm install
npx expo start
```

Press `i` or `a`, or scan the QR code with Expo Go.

```bash
npx expo lint        # lint
npx tsc --noEmit     # typecheck
npx expo-doctor      # dependency / config health
```

### Expo Go vs a development build

Everything works in Expo Go **except speech recognition**, whose native module is not
bundled there. Yaad detects this and degrades honestly: it still records your voice so
nothing is lost, shows an explanatory banner, and hands you a text field. For real voice
capture:

```bash
npx expo run:ios          # or: npx expo run:android
# or, in the cloud:
npx eas-cli@latest build --profile development
```

---

## 3. Where to plug in STT / TTS / LLM

Everything is configured with `EXPO_PUBLIC_*` environment variables. Create `.env` in the
project root (see `.env.example`); none of them are required.

### Speech-to-text

No key needed. Yaad uses the device recognizer via `expo-speech-recognition`
(`src/core/speech/stt.ts`). Locale mapping lives in `recognizerLocale()`: Urdu, Roman Urdu
and mixed input all request `ur-PK`, English requests `en-US`. The privacy setting
**Settings → Where speech is processed** maps to the recognizer's
`requiresOnDeviceRecognition` flag.

To use a cloud STT service instead, implement the `startListening` / `subscribe` contract
in `src/core/speech/stt.ts` — it is a small, self-contained interface (`SttEvent`,
`StartOptions`) and everything above it is already written against it.

### Text-to-speech

No key needed. `src/core/speech/tts.ts` looks for an installed `ur-*` voice, falls back to
a Hindi voice (which shares most of the phoneme inventory and ships far more widely), and
reports unavailable if there is neither — in which case the UI hides the speaker button
rather than reading Urdu in an English voice.

### LLM parsing

Two transports, in `src/core/parse/llm.ts`:

**1. A proxy you control (recommended, and the only shape safe to ship).**

```bash
EXPO_PUBLIC_PARSE_PROXY_URL=https://your-backend.example.com/parse
```

The app POSTs `{ transcript, now, relativeTimes }` and expects the JSON object described by
`llmContract.schema` back. Your backend holds the Anthropic key. The exact model, system
prompt and JSON schema Yaad expects are exported as `llmContract` so your proxy can use
them verbatim — a minimal implementation is in [`docs/parse-proxy.md`](docs/parse-proxy.md).

**2. A direct call, for local development only.**

```bash
EXPO_PUBLIC_ANTHROPIC_API_KEY=sk-ant-...
```

This calls the Messages API from the device with `output_config.format` (JSON schema), so
the response validates against the reminder schema. **Anything bundled into a mobile binary
is readable by anyone who downloads it — never ship a release with this set.**

With neither variable set, `isLlmConfigured()` is false and the offline parser handles
everything. Settings → Privacy shows which of the three states you are in.

### Sync

```bash
EXPO_PUBLIC_SYNC_URL=https://your-backend.example.com/sync
```

Expects `POST {base}/push` and `GET {base}/pull?since=<iso>`; see `src/core/sync/index.ts`
for the exact payloads. Unset, the app is local-only and the account screen says so rather
than implying a backup exists.

---

## 4. Project structure

Routes live in `src/app/`; everything else sits outside it.

```
src/
  app/                        every file here is a screen
    _layout.tsx               providers, fonts, splash, notification routing
    (tabs)/                   Today · Reminders · [mic] · Notes · Calendar
    capture.tsx               full-screen voice capture
    review.tsx                parsed review card
    reminder/[id].tsx  note/[id].tsx
    search.tsx  settings.tsx  profile.tsx  onboarding.tsx
  core/
    models/                   domain types + factories
    db/                       SQLite schema and migrations
    repo/                     one module per entity; every write also queues an outbox entry
    store/                    reducer + context + selectors
    parse/                    lexicon, rule engine, LLM engine, merge, recurrence maths
    speech/                   STT adapter, Urdu TTS
    notifications/            categories, quiet hours, scheduling, follow-ups
    search/                   Urdu ⇄ Roman transliteration and match keys
    sync/                     outbox drain, conflict surfacing, export
    capture/                  the capture → review hand-off
    util/                     ids, dates, media persistence
  components/
    primitives/               Text, Touchable, Chip, Sheet, Banner, Button, Screen, …
    reminders/ notes/ capture/ sheets/
  design/                     tokens, theme, fonts, RTL helpers
  i18n/                       en.ts (source of truth), ur.ts (typed against it), runtime
  hooks/
```

### Data model

Implemented in `src/core/models/types.ts` and persisted as JSON documents with the queried
columns pulled out alongside them — so the domain types can gain optional fields without a
migration, while SQLite still does the filtering and sorting.

`Reminder`, `Note`, `RepeatRule`, `FollowUpRule`, `Place`, `Tag`, `Settings` all match the
spec. Additions worth noting:

- `isAllDay` — a day was stated but no time, so the row reads "Anytime" instead of `00:00`
- `rolledFrom` — set when auto-roll moved a reminder, so the row can say it slipped
- `activity[]` — the history feed on the detail screen
- `confidence` — kept on the saved reminder, not just on the review card
- `revision` (column) — the counter the sync layer compares to detect conflicting edits
- `PendingCapture` — audio that could not be transcribed yet, never discarded
- `OutboxEntry` — one pending change; what makes "nothing is ever lost" true

---

## 5. Voice parsing

`audio → speech-to-text → parse → structured object with per-field confidence → review card`

### The offline engine

`src/core/parse/rules.ts` tokenises the sentence, then extracts recurrence, clock time,
date, person, place and priority, consuming tokens as it goes; whatever is left becomes the
title after the reminder wrapper is stripped from either end ("remind me to …",
"mujhe … yaad dilana"). The vocabulary is in `src/core/parse/lexicon.ts`, with the Urdu
spelling and the Roman spellings people actually type listed together.

Handled in both scripts:

| Input                                       | Result                                                               |
| ------------------------------------------- | -------------------------------------------------------------------- |
| `remind me to call Ahmed at 5`              | reminder · "Call Ahmed" · person Ahmed · 17:00 **flagged ambiguous** |
| `Ahmed ko call karna at 5`                  | reminder · "Ahmed ko call" · person Ahmed                            |
| `har jumeraat ko bijli ka bill yaad dilana` | reminder · "Bijli ka bill" · weekly, Thursday                        |
| `ہر جمعرات کو بجلی کا بل یاد دلانا`         | same, title in Urdu script                                           |
| `kal subah 8 baje doctor ke paas jana hai`  | tomorrow 08:00                                                       |
| `sarhe paanch baje meeting`                 | 17:30                                                                |
| `paune 5 baje nikalna hai`                  | 16:45                                                                |
| `روزانہ صبح دوائی لینا`                     | daily at 08:00                                                       |
| `every 2 weeks water the plants`            | every 2 weeks                                                        |
| `buy milk`                                  | note, **type flagged** for confirmation                              |

Urdu clock idiom (`sarhe` +30, `sawa` +15, `paune` −15, `derh` 1:30, `dhai` 2:30, `baje`),
recurrence (`har roz`, `har jumeraat`, `har hafte`, `har mahine`, `rozana`) and relative
days (`aaj`, `kal`, `parson`) are all first-class.

### Never guessing a time

This is enforced in three places:

1. If nothing about time was said, `dueAt` is `undefined` with confidence `0` — the review
   card offers "Pick a time" or "Keep as Someday" and will not invent one.
2. A bare hour with no AM/PM and no part-of-day word sets `timeAmbiguity`. The card shows
   the next future occurrence _and_ two chips so you pick the half of the day yourself.
3. "kal"/کل means both yesterday and tomorrow in Urdu. It resolves forward, at reduced
   confidence, because a reminder points at the future.

Relative words resolve through `Settings → What times these mean` (morning 09:00, afternoon
14:00, evening 18:00, night 21:00, صبح/subah 08:00) — all editable.

### Bilingual search

`src/core/search/transliterate.ts` reduces both scripts to a shared consonant skeleton —
Urdu script omits short vowels, so dropping them from the Roman side too collapses the two
spellings onto one key. `bijli` and `بجلی` both become `bjl`, so one search box covers both
and prefix matching keeps partial typing useful.

The same module powers the Roman ⇄ script toggle on the review card, backed by a dictionary
of words common in reminders so the display transliteration does not read as a machine
guess. **Whichever script you are looking at when you hit save is what gets stored.**

### Privacy

Stated plainly in Settings → Privacy: the on-device recognizer is used wherever it can be,
and audio only leaves the device for the cloud service you configure yourself. Audio is
deleted after transcription by default (`deleteAudioAfterTranscribe`); voice clips you
attach on purpose are always kept.

---

## 6. What is covered

**MVP, all of it.** Voice capture from every screen; Urdu STT and TTS; natural-language
parsing with per-field confidence and low-confidence flagging; manual create with the
add-context panel; recurring rules including custom intervals and end conditions;
follow-up rules with optional auto-roll; notes with checklists, media and tags, linkable
both ways with reminders; unified cross-script search; rich notifications with inline
actions, quiet hours and pile-up grouping; full Urdu UI with mirrored layout; offline
capture with a sync outbox; and onboarding that reaches a first real capture before it
shows an empty screen.

**States, not just the happy path.** First-run empty, all-clear empty, filtered empty,
loading skeletons (never spinners), offline banner with capture still working, speech
service down (audio saved, type now or transcribe later), no speech detected,
mic permission denied (full text path), notification permission denied, low-confidence
parse, ambiguous AM/PM, sync conflict surfacing, recurring pile-up grouping, and account
deletion with an export-first prompt.

**Accessibility.** 48dp minimum targets throughout, dynamic type, labels in both languages,
colour never carrying meaning alone, and a text-only path through every flow.

### Known limitations

- **Speech recognition needs a development build.** Expo Go falls back to recording plus
  typing, by design, but it is a fallback.
- **Urdu TTS depends on the device.** Many phones ship no Urdu voice; Yaad detects this and
  hides the speaker button rather than faking it.
- **Display transliteration is best-effort.** Roman ⇄ script is exact for the dictionary
  words and rule-based beyond them. It is presented as a reading aid, and the stored value
  is always what you confirmed.
- **The Urdu strings are mine, not a native reviewer's.** They are written for Urdu rather
  than translated word-for-word, but they should be read by a native speaker before release.
- **Sync has no backend.** The client half is complete — outbox, revisions, conflict
  surfacing, export — and the two endpoints it expects are documented above.

### Deliberately deferred to V2

Location and context triggers (the `Place.trigger` field and permissions are already in the
model so switching them on needs no migration), pattern-based smart suggestions,
sub-reminders inside a reminder, home-screen widget, watch complication.
