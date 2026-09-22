/**
 * Urdu <-> Roman bridging.
 *
 * Two different jobs live here and they need different precision:
 *
 * 1. `searchKey` — a lossy consonant skeleton used only for matching. Urdu
 *    script drops short vowels, so if we drop them from the Roman side too the
 *    two spellings of a word collapse onto the same key: "bijli" and بجلی both
 *    become "bjl". This is what makes one search box cover both scripts.
 *
 * 2. `toScript` / `toRoman` — best-effort display transliteration for the
 *    review card toggle. A dictionary handles the words people actually say to
 *    a reminders app; everything else falls back to letter rules. This is
 *    presented in the UI as a reading aid, never as the stored value.
 */

/** Urdu letter -> Roman. Order matters only for the reverse direction. */
const URDU_TO_ROMAN: Record<string, string> = {
  آ: 'a',
  ا: 'a',
  أ: 'a',
  ب: 'b',
  پ: 'p',
  ت: 't',
  ٹ: 't',
  ث: 's',
  ج: 'j',
  چ: 'ch',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ڈ: 'd',
  ذ: 'z',
  ر: 'r',
  ڑ: 'r',
  ز: 'z',
  ژ: 'zh',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'z',
  ط: 't',
  ظ: 'z',
  ع: '',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ک: 'k',
  ك: 'k',
  گ: 'g',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ں: 'n',
  و: 'o',
  ہ: 'h',
  ھ: 'h',
  ۃ: 'h',
  ة: 'h',
  ء: '',
  ی: 'i',
  ي: 'i',
  ے: 'e',
};

/** Diacritics (zabar, zer, pesh, …) carry no weight for matching. */
const URDU_DIACRITICS = /[ً-ْٰٓ-ٕـ]/g;

const EASTERN_TO_WESTERN: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizeDigits(input: string): string {
  return input.replace(/[۰-۹]/g, (d) => EASTERN_TO_WESTERN[d] ?? d);
}

export function isUrduScript(input: string): boolean {
  return /[؀-ۿݐ-ݿﭐ-﷿]/.test(input);
}

/** Character-level Urdu -> Roman. Used as the input to `searchKey`. */
export function urduToRomanChars(input: string): string {
  const cleaned = input.replace(URDU_DIACRITICS, '');
  let out = '';
  for (const ch of cleaned) {
    const mapped = URDU_TO_ROMAN[ch];
    out += mapped === undefined ? ch : mapped;
  }
  return out;
}

/**
 * `ch`, `sh` and `zh` are single letters in Urdu (چ ش ژ), so they collapse to a
 * marker and survive. A bare `h` does not: it is both the aspiration mark (گھ)
 * and a consonant of its own (ہ ح), and Roman spellings disagree constantly
 * ("ghar"/"gar", "subah"/"suba"), so it is dropped from both sides.
 */
const DIGRAPHS: [RegExp, string][] = [
  [/ch/g, 'C'],
  [/sh/g, 'S'],
  [/zh/g, 'Z'],
];

const VOWELS = /[aeiou]/g;

/**
 * Consonant skeleton for one word.
 *
 * Urdu's alif carries a, i and u alike, so any word-initial vowel or semivowel
 * collapses to a single marker: that is what lets "yaad"/یاد and "itwar"/اتوار
 * agree. Doubled letters collapse too, so "bill" and بل meet.
 */
function wordKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9']/g, '');
  w = w.replace(/'/g, '');
  if (!w) return '';

  // Long vowels written two ways in Roman Urdu.
  w = w.replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/ii/g, 'i');

  for (const [pattern, marker] of DIGRAPHS) w = w.replace(pattern, marker);
  w = w.replace(/h/g, '');
  // Standalone `c` is only ever a /k/ once `ch` has been taken out.
  w = w.replace(/c/g, 'k');
  if (!w) return 'h';

  const head = w[0];
  const headIsVowelish = /[aeiouyw]/.test(head);
  const rest = w
    .slice(1)
    .replace(VOWELS, '')
    // y and w are vowel carriers inside a word (bijli, sawere).
    .replace(/[yw]/g, '');

  let key = (headIsVowelish ? 'V' : head) + rest;
  // Collapse runs: "bll" -> "bl".
  key = key.replace(/(.)\1+/g, '$1');
  return key;
}

/**
 * Script-agnostic match key for a whole string. `searchKey('bijli')` and
 * `searchKey('بجلی')` both return 'bjl'.
 */
export function searchKey(input: string): string {
  const normalized = normalizeDigits(input);
  const roman = isUrduScript(normalized) ? urduToRomanChars(normalized) : normalized;
  return roman
    .split(/[\s،،.!?؟:;()"'\-_/\\]+/)
    .map(wordKey)
    .filter(Boolean)
    .join(' ');
}

/** Token-level keys, so a query word can match anywhere in a title. */
export function searchTokens(input: string): string[] {
  return searchKey(input).split(' ').filter(Boolean);
}

/**
 * True when every token of the query appears as a prefix of some token in the
 * haystack — prefix matching keeps partial typing useful in both scripts.
 */
export function matchesQuery(haystack: string, query: string): boolean {
  const q = searchTokens(query);
  if (q.length === 0) return true;
  const h = searchTokens(haystack);
  if (h.length === 0) return false;
  return q.every((token) => h.some((word) => word.startsWith(token)));
}

/**
 * Words common enough in reminders that a letter-by-letter guess would look
 * wrong to a reader. Keyed by exact spelling (with the variants people actually
 * type) rather than by skeleton, because the skeleton deliberately merges
 * ka/ki/ke/ko and that is fine for search but wrong for display.
 */
const DISPLAY_DICTIONARY: { roman: string[]; script: string }[] = [
  { roman: ['bijli'], script: 'بجلی' },
  { roman: ['bill', 'bil'], script: 'بل' },
  { roman: ['pani', 'paani'], script: 'پانی' },
  { roman: ['gas'], script: 'گیس' },
  { roman: ['yaad', 'yad'], script: 'یاد' },
  { roman: ['dilana', 'dilaana'], script: 'دلانا' },
  { roman: ['karna'], script: 'کرنا' },
  { roman: ['karo'], script: 'کرو' },
  { roman: ['call'], script: 'کال' },
  { roman: ['phone', 'fone'], script: 'فون' },
  { roman: ['message', 'msg'], script: 'میسج' },
  { roman: ['dawai', 'dawaai'], script: 'دوائی' },
  { roman: ['doctor'], script: 'ڈاکٹر' },
  { roman: ['bazaar', 'bazar'], script: 'بازار' },
  { roman: ['ghar'], script: 'گھر' },
  { roman: ['daftar'], script: 'دفتر' },
  { roman: ['office'], script: 'آفس' },
  { roman: ['school'], script: 'اسکول' },
  { roman: ['khana'], script: 'کھانا' },
  { roman: ['paisay', 'paise'], script: 'پیسے' },
  { roman: ['jana', 'jaana'], script: 'جانا' },
  { roman: ['lena'], script: 'لینا' },
  { roman: ['dena'], script: 'دینا' },
  { roman: ['har'], script: 'ہر' },
  { roman: ['roz'], script: 'روز' },
  { roman: ['rozana'], script: 'روزانہ' },
  { roman: ['hafte', 'haftay'], script: 'ہفتے' },
  { roman: ['hafta'], script: 'ہفتہ' },
  { roman: ['mahine', 'mahinay'], script: 'مہینے' },
  { roman: ['saal', 'sal'], script: 'سال' },
  { roman: ['din'], script: 'دن' },
  { roman: ['raat'], script: 'رات' },
  { roman: ['subah', 'sub'], script: 'صبح' },
  { roman: ['sawere', 'saweray'], script: 'سویرے' },
  { roman: ['dopahar', 'dopeher'], script: 'دوپہر' },
  { roman: ['shaam', 'sham'], script: 'شام' },
  { roman: ['aaj'], script: 'آج' },
  { roman: ['kal'], script: 'کل' },
  { roman: ['parson', 'parsoon'], script: 'پرسوں' },
  { roman: ['baje', 'bajay'], script: 'بجے' },
  { roman: ['sarhe', 'sarhay'], script: 'ساڑھے' },
  { roman: ['sawa'], script: 'سوا' },
  { roman: ['paune'], script: 'پونے' },
  { roman: ['derh'], script: 'ڈیڑھ' },
  { roman: ['dhai'], script: 'ڈھائی' },
  { roman: ['jumeraat', 'jumerat', 'jumraat'], script: 'جمعرات' },
  { roman: ['juma', 'jumma', 'jumah'], script: 'جمعہ' },
  { roman: ['peer', 'pir'], script: 'پیر' },
  { roman: ['mangal'], script: 'منگل' },
  { roman: ['budh'], script: 'بدھ' },
  { roman: ['sanichar'], script: 'سنیچر' },
  { roman: ['itwar', 'itwaar'], script: 'اتوار' },
  { roman: ['zaroori', 'zaruri'], script: 'ضروری' },
  { roman: ['aham'], script: 'اہم' },
  { roman: ['fauri'], script: 'فوری' },
  { roman: ['note'], script: 'نوٹ' },
  { roman: ['meeting'], script: 'میٹنگ' },
  { roman: ['ko'], script: 'کو' },
  { roman: ['mein', 'main'], script: 'میں' },
  { roman: ['se'], script: 'سے' },
  { roman: ['par'], script: 'پر' },
  { roman: ['ka'], script: 'کا' },
  { roman: ['ki'], script: 'کی' },
  { roman: ['ke'], script: 'کے' },
];

const SCRIPT_BY_ROMAN = new Map<string, string>();
const ROMAN_BY_SCRIPT = new Map<string, string>();
for (const entry of DISPLAY_DICTIONARY) {
  for (const spelling of entry.roman) SCRIPT_BY_ROMAN.set(spelling, entry.script);
  if (!ROMAN_BY_SCRIPT.has(entry.script)) ROMAN_BY_SCRIPT.set(entry.script, entry.roman[0]);
}

/** Roman letter sequences -> Urdu letters, longest first. */
const ROMAN_TO_URDU: [string, string][] = [
  ['kh', 'خ'],
  ['gh', 'غ'],
  ['ch', 'چ'],
  ['sh', 'ش'],
  ['zh', 'ژ'],
  ['th', 'تھ'],
  ['ph', 'پھ'],
  ['bh', 'بھ'],
  ['dh', 'دھ'],
  ['aa', 'ا'],
  ['ee', 'ی'],
  ['oo', 'و'],
  ['ai', 'ے'],
  ['au', 'و'],
  ['a', 'ا'],
  ['b', 'ب'],
  ['c', 'ک'],
  ['d', 'د'],
  ['e', 'ے'],
  ['f', 'ف'],
  ['g', 'گ'],
  ['h', 'ہ'],
  ['i', 'ی'],
  ['j', 'ج'],
  ['k', 'ک'],
  ['l', 'ل'],
  ['m', 'م'],
  ['n', 'ن'],
  ['o', 'و'],
  ['p', 'پ'],
  ['q', 'ق'],
  ['r', 'ر'],
  ['s', 'س'],
  ['t', 'ت'],
  ['u', 'و'],
  ['v', 'و'],
  ['w', 'و'],
  ['x', 'کس'],
  ['y', 'ی'],
  ['z', 'ز'],
];

function romanWordToScript(word: string): string {
  const dictHit = SCRIPT_BY_ROMAN.get(word.toLowerCase());
  if (dictHit) return dictHit;

  let rest = word.toLowerCase();
  let out = '';
  let isFirst = true;
  while (rest.length > 0) {
    const match = ROMAN_TO_URDU.find(([roman]) => rest.startsWith(roman));
    if (!match) {
      out += rest[0];
      rest = rest.slice(1);
      isFirst = false;
      continue;
    }
    const [roman, script] = match;
    // A word-initial long vowel needs the alif-madda form.
    out += isFirst && roman === 'aa' ? 'آ' : script;
    rest = rest.slice(roman.length);
    isFirst = false;
  }
  return out;
}

function urduWordToRoman(word: string): string {
  const dictHit = ROMAN_BY_SCRIPT.get(word);
  if (dictHit) return dictHit;
  return urduToRomanChars(word);
}

/** Display-only: renders a mixed string in Urdu script. */
export function toScript(input: string): string {
  return input.replace(/[A-Za-z]+/g, (word) => romanWordToScript(word));
}

/** Display-only: renders a mixed string in Roman letters. */
export function toRoman(input: string): string {
  return normalizeDigits(input).replace(/[؀-ۿݐ-ݿﭐ-﷿]+/g, (word) => urduWordToRoman(word));
}
