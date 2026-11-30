import { type Collected, htmlToText } from "./html";

/**
 * Markdown to readable text. Code blocks go to `found.code`, images are
 * counted, and syntax that would otherwise be read as words (URLs, list
 * numbers, front matter) is removed. Punctuation such as `#`, `*`, `>` and
 * `|` is left in place: it is never counted as a word anyway.
 */

const OPEN_FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const CLOSE_FENCE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
const LIST_ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const PREFIX = /^[ \t>]*/;
const TASK = /^(?:[-*+]|\d{1,9}[.)])[ \t]+\[[ xX]\](?=[ \t]|$)/;
const ORDERED = /^\d{1,9}[.)](?=[ \t]|$)/;
const REF_DEF = /^\[[^\[\]\n]+\]:[ \t]*\S/;
const FOOTNOTE_DEF = /^\[\^[^\[\]\s]+\]:/;
const HEADING_ID = /[ \t]\{#[\w-]+\}[ \t]*$/;

/** Inline code spans. Their text is read, but never parsed as HTML. */
const CODE_SPAN = /`[^`\n]+`/g;
const TAG_START = /[<&]/g;

const IMAGE = /!\[[^\[\]\n]*\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\[\]\n]*\])/g;
const FOOTNOTE_REF = /\[\^[^\[\]\s]*\]/g;
const LINK = /\[([^\[\]\n]*)\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\[\]\n]*\])/g;

function indentWidth(line: string): number {
  let width = 0;
  for (let i = 0; i < line.length && width < 4; i++) {
    const c = line.charCodeAt(i);
    if (c === 32) width++;
    else if (c === 9) width += 4 - (width % 4);
    else break;
  }
  return width;
}

const OPEN_MATTER = /^(?:---|\+\+\+)\r?\n/;
const CLOSE_YAML = /^(?:---|\.\.\.)[ \t]*\r?$/m;
const CLOSE_TOML = /^\+\+\+[ \t]*\r?$/m;

/** Where YAML (`---`) or TOML (`+++`) front matter ends, or 0 when there is none. Skips a byte-order mark. */
export function frontMatterEnd(s: string): number {
  const bom = s.charCodeAt(0) === 0xfeff ? 1 : 0;
  const open = OPEN_MATTER.exec(bom ? s.slice(1, 6) : s.slice(0, 5));
  if (!open) return 0;
  const start = bom + open[0].length;
  const m = (open[0][0] === "-" ? CLOSE_YAML : CLOSE_TOML).exec(s.slice(start));
  return m ? start + m.index + m[0].length : 0;
}

function stripFrontMatter(s: string): string {
  const end = frontMatterEnd(s);
  return end > 0 ? s.slice(end) : s;
}

/** Removes block markers that would be read as words: list numbers, task boxes, link definitions. */
function cleanLine(line: string): string {
  const prefix = (PREFIX.exec(line) ?? [""])[0];
  let rest = line.slice(prefix.length);
  if (FOOTNOTE_DEF.test(rest)) return rest.replace(FOOTNOTE_DEF, " ");
  if (REF_DEF.test(rest) && prefix.indexOf(">") < 0 && indentWidth(prefix) < 4) return "";
  if (TASK.test(rest)) rest = rest.replace(TASK, " ");
  else if (ORDERED.test(rest)) rest = rest.replace(ORDERED, " ");
  if (rest.charCodeAt(0) === 35 /* # */) rest = rest.replace(HEADING_ID, "");
  return rest;
}

export function markdownToText(markdown: string, found: Collected): string {
  const lines = stripFrontMatter(markdown).split("\n");
  const prose: string[] = [];
  const code: string[] = [];
  let fenceChar = "";
  let fenceLength = 0;
  let prevBlank = true;
  let inList = false;
  let inIndentedCode = false;

  for (const line of lines) {
    // First character that is not a space or tab, and how far in it is.
    let start = 0;
    while (start < line.length) {
      const c = line.charCodeAt(start);
      if (c !== 32 && c !== 9) break;
      start++;
    }
    const first = line.charCodeAt(start);

    if (fenceChar) {
      const close = first === 96 || first === 126 ? CLOSE_FENCE.exec(line) : null;
      if (close && close[1] && close[1][0] === fenceChar && close[1].length >= fenceLength) {
        fenceChar = "";
        prevBlank = true;
      } else {
        code.push(line);
      }
      continue;
    }

    if (first === 96 /* ` */ || first === 126 /* ~ */) {
      const open = OPEN_FENCE.exec(line);
      if (open && open[1] && !(open[1][0] === "`" && (open[2] ?? "").indexOf("`") >= 0)) {
        fenceChar = open[1][0] ?? "";
        fenceLength = open[1].length;
        inIndentedCode = false;
        if (code.length > 0) code.push("");
        continue;
      }
    }

    if (start === line.length) {
      prose.push("");
      prevBlank = true;
      continue;
    }

    const indent = start === 0 ? 0 : indentWidth(line);
    if (indent >= 4 && (inIndentedCode || (prevBlank && !inList))) {
      code.push(line);
      inIndentedCode = true;
      prevBlank = false;
      continue;
    }
    inIndentedCode = false;

    // Only lines starting with a list marker, quote, bracket or heading need cleaning.
    const marker = first === 45 || first === 42 || first === 43 || (first >= 48 && first <= 57);
    if (marker && LIST_ITEM.test(line)) inList = true;
    else if (indent === 0 && prevBlank) inList = false;

    prose.push(marker || first === 62 || first === 91 || first === 35 ? cleanLine(line) : line);
    prevBlank = false;
  }

  if (code.length > 0) found.code.push(code.join("\n"));

  let text = prose.join("\n");
  if (text.indexOf("`") >= 0) text = text.replace(CODE_SPAN, (span) => span.replace(TAG_START, " "));
  text = htmlToText(text, found);
  text = text.replace(IMAGE, () => {
    found.images++;
    return " ";
  });
  text = text.replace(FOOTNOTE_REF, " ");
  text = text.replace(LINK, "$1");
  return text;
}
