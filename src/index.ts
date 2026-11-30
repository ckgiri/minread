import { type Format, type MinreadOptions, type MinreadResult, cleanOptions, empty, formatDuration, timeParts } from "./core";
import { type Collected, htmlToText } from "./html";
import { markdownToText } from "./markdown";

export type { Format, MinreadOptions, MinreadResult, Rounding } from "./core";
export { formatDuration };

function toText(input: unknown): string {
  if (typeof input === "string") return input;
  if (typeof input === "number" || typeof input === "bigint") return String(input);
  return "";
}

const STARTS_WITH_TAG = /^\s*<(?:!doctype\b|[a-zA-Z][a-zA-Z0-9-]*)[^<>]*>/i;
const CLOSING_TAG = /<\/(?:html|body|p|div|span|a|h[1-6]|ul|ol|li|article|section|main|header|footer|table|tr|td|blockquote|pre|code|em|strong|b|i)\s*>/i;
const STRONG_MARKDOWN = /^(?:#{1,6}[ \t]|[ \t]*(?:```|~~~))|!?\[[^\[\]\n]*\]\([^()\n]*\)/m;
const MARKDOWN =
  /^(?:#{1,6}[ \t]|[ \t]*(?:```|~~~)|[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\S|>[ \t]|\|.*\|[ \t]*$)|!?\[[^\[\]\n]*\]\([^()\n]*\)|\*\*[^*\n]+\*\*/m;

/** Guesses the format of `text`: "html", "markdown" or "text". */
export function detectFormat(text: unknown): Exclude<Format, "auto"> {
  const s = toText(text);
  if (!s) return "text";
  if (/^(?:---|\+\+\+)\r?\n/.test(s)) return "markdown";
  if (STARTS_WITH_TAG.test(s) && CLOSING_TAG.test(s)) return STRONG_MARKDOWN.test(s) ? "markdown" : "html";
  if (MARKDOWN.test(s)) return "markdown";
  if (CLOSING_TAG.test(s)) return "html";
  return "text";
}

function compute(input: unknown, options: MinreadOptions): MinreadResult {
  const raw = toText(input);
  const source = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const text = source.indexOf("\r") >= 0 ? source.replace(/\r\n?/g, "\n") : source;

  const format = options.format && options.format !== "auto" ? options.format : detectFormat(text);
  const found: Collected = { images: 0, code: [] };
  const prose = format === "markdown" ? markdownToText(text, found) : format === "html" ? htmlToText(text, found) : text;
  return timeParts({ prose, code: found.code, images: found.images }, options);
}

/**
 * Estimates the reading time of text, Markdown or HTML.
 *
 * ```js
 * minread("A long blog post ...").text; // "3 min read"
 * ```
 *
 * Never throws: odd input gives `{ text: "0 min read", minutes: 0, ... }`.
 */
export function minread(input: unknown, options?: MinreadOptions): MinreadResult {
  try {
    return compute(input, cleanOptions(options));
  } catch {
    return empty();
  }
}

/** Same as `minread`. */
export const readingTime = minread;

/** Counts the words a reader reads: space-separated words plus CJK and Thai characters, without code. */
export function countWords(input: unknown, options?: Pick<MinreadOptions, "format">): number {
  return minread(input, { format: options?.format }).words;
}

export default minread;
