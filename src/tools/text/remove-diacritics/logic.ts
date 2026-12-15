import type { Options } from './options';

/*
 * Only the marks that sit on a letter as an accent are removed: the combining diacritics blocks,
 * and optionally Hebrew points and Arabic vowel signs. Marks that are part of a letter in other
 * scripts (Indic vowel signs, Thai tone marks) carry meaning that would be lost, so they stay.
 * The enclosing marks of U+20DD to U+20E4 are skipped: they make keycap and enclosed emoji.
 */
const ACCENT =
  /(?:[\u0300-\u036F]|[\u1AB0-\u1AFF]|[\u1DC0-\u1DFF]|[\u20D0-\u20DC]|\u20E1|[\u20E5-\u20FF]|[\uFE20-\uFE2F])/gu;
// Arabic maddah and hamza (U+0653-U+0655) are left out: \u0623, \u0624, \u0626 and \u0622 are letters of their own.
const VOWEL_MARK =
  /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u064B-\u0652\u0656-\u065F\u0670]/gu;

/** Letters with a stroke, a ligature or a special form: they have no decomposition to strip. */
const PLAIN = new Map<string, string>([
  ["ø", 'o'],
  ["Ø", 'O'],
  ["ł", 'l'],
  ["Ł", 'L'],
  ["đ", 'd'],
  ["Đ", 'D'],
  ["ð", 'd'],
  ["Ð", 'D'],
  ["ħ", 'h'],
  ["Ħ", 'H'],
  ["ı", 'i'],
  ["ŀ", 'l'],
  ["Ŀ", 'L'],
  ["ŧ", 't'],
  ["Ŧ", 'T'],
  ["ƀ", 'b'],
  ["ƚ", 'l'],
  ["ɨ", 'i'],
  ["ʉ", 'u'],
  ["ƶ", 'z'],
  ["Ƶ", 'Z'],
  ["ǥ", 'g'],
  ["Ǥ", 'G'],
  ["ſ", 's'],
  ["ß", 'ss'],
  ["ẞ", 'SS'],
  ["æ", 'ae'],
  ["Æ", 'AE'],
  ["œ", 'oe'],
  ["Œ", 'OE'],
  ["þ", 'th'],
  ["Þ", 'TH'],
]);

/*
 * A base character with the marks that follow it, or marks with no base. ASCII letters on their
 * own never match, so plain English text is passed over without work.
 */
const CLUSTER = /[\0-\x7F]?\p{M}+|[^\0-\x7F]\p{M}*/gu;

export interface Stripped { output: string; marks: number; letters: number }

export function removeDiacritics(input: string, options: Options): Stripped {
  let marks = 0;
  let letters = 0;
  const output = input.replaceAll(CLUSTER, (cluster: string, offset: number, whole: string) => {
    const next = whole.charAt(offset + cluster.length);
    if (options.plainLetters && PLAIN.get(cluster) !== undefined) {
      letters += 1;
      return plainFor(cluster, next);
    }
    const decomposed = cluster.normalize('NFD');
    let stripped = decomposed.replaceAll(ACCENT, () => {
      marks += 1;
      return '';
    });
    if (options.vowelMarks) {
      stripped = stripped.replaceAll(VOWEL_MARK, () => {
        marks += 1;
        return '';
      });
    }
    // Nothing removed: hand the cluster back exactly as it was, not in another normal form.
    if (stripped === decomposed) return cluster;
    const recomposed = stripped.normalize('NFC');
    if (options.plainLetters && PLAIN.get(recomposed) !== undefined) {
      letters += 1;
      return plainFor(recomposed, next);
    }
    return recomposed;
  });
  return { output, marks, letters };
}

/** "Æ" before a lowercase letter starts a capitalised word: "Ærø" becomes "Aero", not "AEro". */
function plainFor(letter: string, next: string): string {
  const plain = PLAIN.get(letter) ?? letter;
  if (plain.length > 1 && plain === plain.toUpperCase() && /\p{Ll}/u.test(next)) {
    return plain.charAt(0) + plain.slice(1).toLowerCase();
  }
  return plain;
}
