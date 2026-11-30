/**
 * HTML to readable text. Every step is a single forward scan, so the time
 * stays linear even for broken or hostile markup.
 */

export interface Collected {
  /** Images found (`<img>` tags and Markdown images). */
  images: number;
  /** Code blocks found, as plain text. */
  code: string[];
}

const ch = (...codes: number[]): string => String.fromCharCode(...codes);

/** Elements removed together with their content. `pre` is kept aside as code. */
const BLOCK_OPEN = /<(script|style|noscript|template|head|svg|pre)\b[^<>]*>/gi;
const BLOCK_CLOSE: Record<string, RegExp> = {};
for (const name of ["script", "style", "noscript", "template", "head", "svg", "pre"]) {
  BLOCK_CLOSE[name] = new RegExp("</" + name + "\\s*>", "gi");
}

/** Tags that sit inside a word without breaking it: `<b>re</b>ad` is one word. */
const INLINE_NAMES = [
  "a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "del", "dfn", "em", "font", "i", "ins",
  "kbd", "mark", "q", "s", "samp", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr",
];

/**
 * A small number for a tag name of up to 6 letters (case-insensitive), or -1
 * for longer names and names with digits or hyphens. Avoids making a string per tag.
 */
function nameKey(s: string, start: number, end: number): number {
  if (end - start > 6) return -1;
  let key = 0;
  for (let i = start; i < end; i++) {
    const c = (s.charCodeAt(i) | 32) - 96;
    if (c < 1 || c > 26) return -1;
    key = key * 32 + c;
  }
  return key;
}

export const INLINE_TAGS = new Set(INLINE_NAMES);
const INLINE = new Set(INLINE_NAMES.map((name) => nameKey(name, 0, name.length)));
const IMG = nameKey("img", 0, 3);

const ENTITY = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,31}));/g;

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  shy: ch(0x00ad), zwj: ch(0x200d), zwnj: ch(0x200c),
  ndash: "-", mdash: " - ", hellip: "...", middot: " ", bull: " ",
  lsquo: "'", rsquo: ch(0x2019), sbquo: "'", ldquo: '"', rdquo: '"', bdquo: '"',
  laquo: '"', raquo: '"',
};

export function removeComments(s: string): string {
  let i = s.indexOf("<!--");
  if (i < 0) return s;
  let out = "";
  let last = 0;
  while (i >= 0) {
    out += s.slice(last, i) + " ";
    const end = s.indexOf("-->", i + 4);
    if (end < 0) {
      last = s.length;
      break;
    }
    last = end + 3;
    i = s.indexOf("<!--", last);
  }
  return out + s.slice(last);
}

/**
 * Removes script, style and similar elements; moves `<pre>` content to `found.code`.
 * An opening tag with no closing tag is removed on its own, so a stray
 * `<script>` in a sentence doesn't hide the rest of the page.
 */
function removeBlocks(s: string, found: Collected): string {
  if (s.indexOf("<") < 0) return s;
  BLOCK_OPEN.lastIndex = 0;
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  // Names with no closing tag left, so each is searched for at most once.
  const unclosed = new Set<string>();
  while ((m = BLOCK_OPEN.exec(s)) !== null) {
    const name = (m[1] ?? "").toLowerCase();
    const openEnd = m.index + m[0].length;
    out += s.slice(last, m.index) + " ";
    last = openEnd;
    const close = BLOCK_CLOSE[name];
    if (!close || m[0].endsWith("/>") || unclosed.has(name)) continue;
    close.lastIndex = openEnd;
    const c = close.exec(s);
    if (!c) {
      unclosed.add(name);
      continue;
    }
    if (name === "pre") found.code.push(decodeEntities(stripTags(s.slice(openEnd, c.index), found)));
    last = c.index + c[0].length;
    BLOCK_OPEN.lastIndex = last;
  }
  return out + s.slice(last);
}

/** Removes tags. Counts `<img>` tags in `found.images`. */
export function stripTags(s: string, found: Collected): string {
  let i = s.indexOf("<");
  if (i < 0) return s;
  const n = s.length;
  let out = "";
  let last = 0;
  let nextGt = -1;
  let nextLt = -1;
  while (i >= 0 && i < n - 1) {
    let j = i + 1;
    const first = s.charCodeAt(j);
    const special = first === 33 /* ! */ || first === 63; /* ? */
    if (first === 47 /* / */) j++;
    const lower = s.charCodeAt(j) | 32;
    if (!special && !(lower >= 97 && lower <= 122)) {
      i = s.indexOf("<", i + 1);
      continue;
    }
    // Tag name: letters, digits and hyphens.
    let nameEnd = j;
    if (!special) {
      while (nameEnd < n) {
        const c = s.charCodeAt(nameEnd);
        const l = c | 32;
        if ((l >= 97 && l <= 122) || (c >= 48 && c <= 57) || c === 45) nameEnd++;
        else break;
      }
    }
    // The tag ends at the next ">", unless a "<" comes first. Both positions
    // only move forward, so the scan stays linear on input like "<a<a<a".
    if (nextGt < nameEnd) nextGt = s.indexOf(">", nameEnd);
    if (nextLt <= i) nextLt = s.indexOf("<", i + 1);
    if (nextGt < 0) break;
    if (nextLt >= 0 && nextLt < nextGt) {
      i = nextLt;
      continue;
    }
    const k = nextGt;
    let replacement = " ";
    if (!special) {
      const key = nameKey(s, j, nameEnd);
      if (key === IMG) found.images++;
      else if (INLINE.has(key)) replacement = "";
    }
    out += s.slice(last, i) + replacement;
    last = k + 1;
    i = nextLt > k ? nextLt : s.indexOf("<", last);
  }
  return out + s.slice(last);
}

export function decodeEntities(s: string): string {
  if (s.indexOf("&") < 0) return s;
  return s.replace(ENTITY, (_m, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name !== undefined) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? "";
    const code = dec !== undefined ? parseInt(dec, 10) : parseInt(hex ?? "", 16);
    if (!(code > 0 && code <= 0x10ffff) || (code >= 0xd800 && code <= 0xdfff)) return "";
    return String.fromCodePoint(code);
  });
}

/** Turns HTML into readable text. */
export function htmlToText(html: string, found: Collected): string {
  return decodeEntities(stripTags(removeBlocks(removeComments(html), found), found));
}
