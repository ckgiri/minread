/**
 * Unicode-aware counting in one pass over the text.
 *
 * Scripts written without spaces between words (Chinese, Japanese, Korean,
 * Thai, Lao, Khmer, Myanmar) are counted per character. Everything else is
 * counted per word: a run of letters, digits and combining marks, joined by
 * apostrophes, hyphens and a few other in-word characters (don't,
 * well-known, Node.js, 1,000, 10:30).
 */

/** Character classes. */
const OTHER = 1;
const LETTER = 2; // starts or continues a word
const MARK = 3; // continues a word: combining marks, ZWNJ, ZWJ, soft hyphen
const CHAR = 4; // counted on its own: CJK, Thai and similar
const JOINER = 5; // joins two parts of one word

const CHAR_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
const COMBINING = /\p{M}/u;

function classify(cp: number): number {
  if (cp === 0x200c || cp === 0x200d || cp === 0x00ad) return MARK;
  if (cp === 0x2019 || cp === 0x2010 || cp === 0x2011) return JOINER;
  const c = String.fromCodePoint(cp);
  if (LETTER_OR_NUMBER.test(c)) return CHAR_SCRIPT.test(c) ? CHAR : LETTER;
  if (COMBINING.test(c)) return MARK;
  return OTHER;
}

/** Classes for the Basic Multilingual Plane, filled in as characters are seen. 0 means not yet known. */
let bmp: Uint8Array | undefined;
const astral = new Map<number, number>();

function table(): Uint8Array {
  if (bmp) return bmp;
  const t = new Uint8Array(0x10000);
  for (let c = 0; c < 128; c++) {
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) t[c] = LETTER;
    else t[c] = "'_.,:/@-".indexOf(String.fromCharCode(c)) >= 0 ? JOINER : OTHER;
  }
  // Surrogates are handled in count().
  for (let c = 0xd800; c <= 0xdfff; c++) t[c] = OTHER;
  bmp = t;
  return t;
}

export interface Counts {
  /** Space-separated words. */
  words: number;
  /** Characters from scripts written without spaces (CJK, Thai and similar). */
  chars: number;
}

export function count(text: string): Counts {
  if (!text) return { words: 0, chars: 0 };
  const t = table();
  let words = 0;
  let chars = 0;
  let inWord = false;
  let joined = false;
  const n = text.length;
  for (let i = 0; i < n; i++) {
    let code = text.charCodeAt(i);
    let k = t[code] as number;
    if (k === 0) {
      k = classify(code);
      t[code] = k;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < n) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        i++;
        code = (code - 0xd800) * 0x400 + (low - 0xdc00) + 0x10000;
        k = astral.get(code) ?? 0;
        if (k === 0) {
          k = classify(code);
          if (astral.size < 10000) astral.set(code, k);
        }
      }
    }

    if (k === LETTER) {
      if (!inWord) words++;
      inWord = true;
      joined = false;
    } else if (k === MARK) {
      if (joined) inWord = joined = false;
    } else if (k === JOINER) {
      if (inWord && !joined) joined = true;
      else inWord = joined = false;
    } else {
      if (k === CHAR) chars++;
      inWord = joined = false;
    }
  }
  return { words, chars };
}
