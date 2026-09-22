import type { Frequency, Priority, Weekday } from '@/core/models/types';

/**
 * Vocabulary for the offline parser.
 *
 * Every entry lists the Urdu-script spelling alongside the Roman spellings
 * people actually type, because a single sentence routinely mixes all three
 * ("Ahmed ko call karna at 5"). Patterns are matched against normalised
 * lowercase tokens.
 */
export type Lexeme<T> = { value: T; words: string[] };

export const WEEKDAYS: Lexeme<Weekday>[] = [
  { value: 0, words: ['sunday', 'sun', 'itwar', 'itwaar', 'اتوار'] },
  { value: 1, words: ['monday', 'mon', 'peer', 'pir', 'somwar', 'somvar', 'پیر', 'سوموار'] },
  { value: 2, words: ['tuesday', 'tue', 'tues', 'mangal', 'mangalwar', 'منگل'] },
  { value: 3, words: ['wednesday', 'wed', 'budh', 'budhwar', 'بدھ'] },
  {
    value: 4,
    words: ['thursday', 'thu', 'thur', 'thurs', 'jumeraat', 'jumerat', 'jumraat', 'جمعرات'],
  },
  { value: 5, words: ['friday', 'fri', 'juma', 'jumma', 'jumah', 'جمعہ', 'جمعة'] },
  { value: 6, words: ['saturday', 'sat', 'sanichar', 'saniche', 'سنیچر', 'ہفتے'] },
];

export const MONTHS: Lexeme<number>[] = [
  { value: 0, words: ['january', 'jan', 'janwari', 'جنوری'] },
  { value: 1, words: ['february', 'feb', 'farwari', 'فروری'] },
  { value: 2, words: ['march', 'mar', 'march', 'مارچ'] },
  { value: 3, words: ['april', 'apr', 'aprail', 'اپریل'] },
  { value: 4, words: ['may', 'mai', 'مئی'] },
  { value: 5, words: ['june', 'jun', 'جون'] },
  { value: 6, words: ['july', 'jul', 'جولائی'] },
  { value: 7, words: ['august', 'aug', 'agast', 'اگست'] },
  { value: 8, words: ['september', 'sep', 'sept', 'ستمبر'] },
  { value: 9, words: ['october', 'oct', 'aktobar', 'اکتوبر'] },
  { value: 10, words: ['november', 'nov', 'نومبر'] },
  { value: 11, words: ['december', 'dec', 'disambar', 'دسمبر'] },
];

/** Day offsets relative to today. */
export const RELATIVE_DAYS: Lexeme<number>[] = [
  { value: 0, words: ['today', 'tonight', 'aaj', 'آج'] },
  // Urdu "kal" is both yesterday and tomorrow; a reminder is forward-looking,
  // so it resolves to tomorrow, and the parser lowers its confidence for it.
  { value: 1, words: ['tomorrow', 'tmrw', 'kal', 'کل'] },
  { value: 2, words: ['parson', 'parsoon', 'پرسوں'] },
];

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night' | 'subah';

export const DAY_PARTS: Lexeme<DayPart>[] = [
  { value: 'subah', words: ['subah', 'sawere', 'saweray', 'صبح', 'سویرے'] },
  { value: 'morning', words: ['morning', 'am'] },
  { value: 'afternoon', words: ['afternoon', 'noon', 'dopahar', 'dopeher', 'دوپہر'] },
  { value: 'evening', words: ['evening', 'shaam', 'sham', 'شام'] },
  { value: 'night', words: ['night', 'tonight', 'raat', 'رات'] },
];

/** Cardinals up to twelve — enough for clock times and small intervals. */
export const NUMBER_WORDS: Lexeme<number>[] = [
  { value: 1, words: ['one', 'aik', 'ek', 'ایک'] },
  { value: 2, words: ['two', 'do', 'دو'] },
  { value: 3, words: ['three', 'teen', 'تین'] },
  { value: 4, words: ['four', 'char', 'chaar', 'چار'] },
  { value: 5, words: ['five', 'panch', 'paanch', 'پانچ'] },
  { value: 6, words: ['six', 'che', 'chay', 'cheh', 'چھ', 'چھے'] },
  { value: 7, words: ['seven', 'saat', 'سات'] },
  { value: 8, words: ['eight', 'aath', 'آٹھ'] },
  { value: 9, words: ['nine', 'nau', 'نو'] },
  { value: 10, words: ['ten', 'das', 'دس'] },
  { value: 11, words: ['eleven', 'gyarah', 'gyara', 'گیارہ'] },
  { value: 12, words: ['twelve', 'barah', 'bara', 'بارہ'] },
];

/**
 * Urdu clock modifiers. `sarhe paanch` is 5:30, `paune paanch` is 4:45, and
 * `derh`/`dhai` are whole times in themselves.
 */
export const CLOCK_MODIFIERS: Lexeme<number>[] = [
  { value: 30, words: ['sarhe', 'sarhay', 'saarhe', 'ساڑھے'] },
  { value: 15, words: ['sawa', 'sava', 'سوا'] },
  { value: -15, words: ['paune', 'pone', 'پونے'] },
];

/** Fixed half-hour times that Urdu names with a single word. */
export const FIXED_TIMES: Lexeme<number>[] = [
  { value: 1 * 60 + 30, words: ['derh', 'derrh', 'ڈیڑھ'] },
  { value: 2 * 60 + 30, words: ['dhai', 'dhaai', 'ڈھائی'] },
];

/** "o'clock" — the strongest signal that the preceding number is a time. */
export const OCLOCK_WORDS = ['baje', 'bajay', 'bje', 'بجے', "o'clock", 'oclock'];

/** Marks the sentence as recurring: "har jumeraat", "every Thursday". */
export const EVERY_WORDS = ['every', 'each', 'har', 'ہر'];

export const FREQUENCY_WORDS: Lexeme<Frequency>[] = [
  { value: 'daily', words: ['daily', 'rozana', 'rozaana', 'روزانہ', 'روز'] },
  { value: 'weekly', words: ['weekly', 'hafte', 'haftay', 'hafta', 'ہفتے', 'ہفتہ'] },
  { value: 'monthly', words: ['monthly', 'mahine', 'mahinay', 'maheene', 'مہینے', 'مہینہ'] },
  { value: 'yearly', words: ['yearly', 'annually', 'saal', 'sal', 'سال'] },
];

/** Units for "every N <unit>" custom intervals. */
export const UNIT_WORDS: Lexeme<Frequency>[] = [
  { value: 'daily', words: ['day', 'days', 'din', 'roz', 'دن', 'روز'] },
  { value: 'weekly', words: ['week', 'weeks', 'hafte', 'haftay', 'hafta', 'ہفتے', 'ہفتہ'] },
  { value: 'monthly', words: ['month', 'months', 'mahine', 'mahinay', 'مہینے', 'مہینہ'] },
  { value: 'yearly', words: ['year', 'years', 'saal', 'sal', 'سال'] },
];

export const WEEKDAYS_PHRASE = ['weekdays', 'weekday', 'kaam ke din', 'ہفتے کے دن'];

export const PRIORITY_WORDS: Lexeme<Priority>[] = [
  {
    value: 'high',
    words: [
      'urgent',
      'important',
      'asap',
      'critical',
      'zaroori',
      'zaruri',
      'aham',
      'fauri',
      'ضروری',
      'اہم',
      'فوری',
    ],
  },
  {
    value: 'low',
    words: ['sometime', 'someday', 'whenever', 'eventually', 'kabhi', 'کبھی'],
  },
];

/** Phrases that mean "this is a reminder", not a note. */
export const REMINDER_MARKERS = [
  'remind',
  'reminder',
  'remember',
  'yaad',
  'yad',
  'dilana',
  'dilaana',
  'dila',
  'یاد',
  'دلانا',
  'دلادینا',
  'یاددہانی',
];

/** Phrases that mean "just write this down". */
export const NOTE_MARKERS = [
  'note',
  'notes',
  'jot',
  'idea',
  'thought',
  'list',
  'likh',
  'likhna',
  'نوٹ',
  'لکھنا',
  'لکھ',
];

/** Urdu postpositions that mark the preceding token as a person. */
export const PERSON_POSTPOSITIONS = ['ko', 'کو', 'se', 'سے'];

/** English verbs whose object is usually a person. */
export const PERSON_VERBS = ['call', 'ring', 'text', 'message', 'email', 'meet', 'ask', 'tell'];

export const PLACE_PREPOSITIONS = ['at', 'in', 'from', 'mein', 'میں', 'par', 'پر', 'سے'];

/** Common places, so "at the office" is recognised without a contacts lookup. */
export const PLACE_WORDS = [
  'home',
  'office',
  'work',
  'school',
  'market',
  'shop',
  'hospital',
  'clinic',
  'gym',
  'bank',
  'ghar',
  'daftar',
  'bazaar',
  'bazar',
  'dukan',
  'گھر',
  'دفتر',
  'بازار',
  'دکان',
  'اسکول',
  'ہسپتال',
];

/** Filler removed from the title once the structured fields are extracted. */
export const TITLE_NOISE = [
  'remind',
  'reminder',
  'me',
  'to',
  'please',
  'pls',
  'i',
  'need',
  'have',
  'has',
  'a',
  'an',
  'the',
  'mujhe',
  'mujhay',
  'yaad',
  'dilana',
  'dilaana',
  'dila',
  'dena',
  'karna',
  'مجھے',
  'یاد',
  'دلانا',
  'دلا',
  'کرنا',
];

/** Builds a lookup from every spelling to its value. */
export function indexLexemes<T>(lexemes: Lexeme<T>[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const lexeme of lexemes) {
    for (const word of lexeme.words) map.set(word, lexeme.value);
  }
  return map;
}

export const WEEKDAY_INDEX = indexLexemes(WEEKDAYS);
export const MONTH_INDEX = indexLexemes(MONTHS);
export const RELATIVE_DAY_INDEX = indexLexemes(RELATIVE_DAYS);
export const DAY_PART_INDEX = indexLexemes(DAY_PARTS);
export const NUMBER_INDEX = indexLexemes(NUMBER_WORDS);
export const CLOCK_MODIFIER_INDEX = indexLexemes(CLOCK_MODIFIERS);
export const FIXED_TIME_INDEX = indexLexemes(FIXED_TIMES);
export const FREQUENCY_INDEX = indexLexemes(FREQUENCY_WORDS);
export const UNIT_INDEX = indexLexemes(UNIT_WORDS);
export const PRIORITY_INDEX = indexLexemes(PRIORITY_WORDS);
