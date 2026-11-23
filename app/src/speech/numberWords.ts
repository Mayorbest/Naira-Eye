/**
 * Turns an amount into a list of clip IDs that are played back to back.
 *
 * Each ID matches a recorded file: assets/voice/<lang>/<id>.m4a
 * e.g. 3,500 in English -> ["3", "thousand", "5", "hundred", "naira"]
 *
 * English and Pidgin share the same number structure, so a few dozen clips
 * cover every total up to 999,999,999. Pidgin speakers read amounts the
 * English way ("three thousand five hundred naira"), with Pidgin phrases
 * around them ("Na", "e don reach").
 *
 * Yoruba, Hausa and Igbo count differently (Yoruba especially: 500 is
 * "ẹẹdẹgbẹta", built by subtraction from multiples of 20 and 200). Don't fake
 * those with English rules. For the MVP they get one recorded phrase per
 * note value plus a recorded phrase for each common total, and anything
 * else falls back to Pidgin/English. Add a proper composer per language
 * once a native speaker has checked the rules (that's a co-design point).
 */

const ONES = [
  'zero', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '10', '11', '12', '13', '14', '15', '16', '17', '18', '19',
];
const TENS = ['', '', '20', '30', '40', '50', '60', '70', '80', '90'];

function under1000(n: number, out: string[]) {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) {
    out.push(ONES[h]!, 'hundred');
    if (rest > 0) out.push('and');
  }
  if (rest >= 20) {
    out.push(TENS[Math.floor(rest / 10)]!);
    if (rest % 10) out.push(ONES[rest % 10]!);
  } else if (rest > 0) {
    out.push(ONES[rest]!);
  }
}

/** English-structure number -> clip ids. 0 -> ["zero"]. */
export function numberToClipIds(n: number): string[] {
  n = Math.floor(Math.abs(n));
  if (n === 0) return ['zero'];
  const out: string[] = [];
  const groups: Array<[number, string | null]> = [
    [1_000_000, 'million'],
    [1_000, 'thousand'],
    [1, null],
  ];
  let rem = n;
  for (const [size, word] of groups) {
    const chunk = Math.floor(rem / size);
    rem %= size;
    if (chunk === 0) continue;
    under1000(chunk, out);
    if (word) out.push(word);
  }
  return out;
}

/** Plain text version, used for the TTS fallback and for tests. */
const WORDS: Record<string, string> = {
  zero: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six',
  7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve',
  13: 'thirteen', 14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen',
  18: 'eighteen', 19: 'nineteen', 20: 'twenty', 30: 'thirty', 40: 'forty',
  50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety',
  hundred: 'hundred', thousand: 'thousand', million: 'million', and: 'and',
};

export function clipIdsToText(ids: string[]): string {
  return ids.map((id) => WORDS[id] ?? id).join(' ');
}

/** Every number clip a voice actor must record for English/Pidgin. */
export const NUMBER_CLIP_IDS = [
  ...ONES,
  ...TENS.filter(Boolean),
  'hundred',
  'thousand',
  'million',
  'and',
];
