import { count } from "./count";
import { type Collected, htmlToText } from "./html";
import { markdownToText } from "./markdown";

export type Format = "auto" | "text" | "markdown" | "html";
export type Rounding = "up" | "nearest" | "down";

export interface MinreadOptions {
  /** Reading speed for normal text. Default 230. */
  wordsPerMinute?: number;
  /** Reading speed for Chinese, Japanese, Korean, Thai and similar scripts, in characters. Default 500. */
  charsPerMinute?: number;
  /** Reading speed for code blocks. Default 100. */
  codeWordsPerMinute?: number;
  /** Add time for code blocks. Default true. */
  code?: boolean;
  /** Add time for images. Default true. */
  images?: boolean;
  /** Seconds per image: a number, or a function of the image's index (0 for the first). Default 12, 11, 10 ... down to 3. */
  imageSeconds?: number | ((index: number) => number);
  /** Input format. Default "auto". */
  format?: Format;
  /** How `minutes` is rounded for `text`. Default "up". */
  round?: Rounding;
  /** Smallest number of minutes shown in `text`. */
  minMinutes?: number;
  /** Text after the number, e.g. "min" gives "3 min". Default "min read" (with hours for long texts). */
  label?: string;
  /** Builds `text` from the rounded minutes. Use it for other languages. */
  formatText?: (minutes: number) => string;
}

export interface MinreadResult {
  /** Ready to show, e.g. "3 min read". */
  text: string;
  /** Exact reading time in minutes, not rounded. */
  minutes: number;
  /** Reading time in milliseconds. */
  time: number;
  /** Words read: space-separated words plus CJK and Thai characters. Code is not included. */
  words: number;
  /** Images found. */
  images: number;
  /** Lines of code in code blocks. Present only when there are code blocks. */
  codeLines?: number;
}

const DEFAULT_WPM = 230;
const DEFAULT_CPM = 500;
const DEFAULT_CODE_WPM = 100;

/** Medium-style image time: 12 s for the first image, then one second less each, down to 3 s. */
const defaultImageSeconds = (index: number): number => Math.max(12 - index, 3);

function toText(input: unknown): string {
  if (typeof input === "string") return input;
  if (typeof input === "number" || typeof input === "bigint") return String(input);
  return "";
}

function rate(value: unknown, fallback: number): number {
  return typeof value === "number" && value > 0 && Number.isFinite(value) ? value : fallback;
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

function imageSeconds(n: number, option: MinreadOptions["imageSeconds"]): number {
  if (n <= 0) return 0;
  if (typeof option === "number") return option > 0 && Number.isFinite(option) ? option * n : 0;
  const perImage = typeof option === "function" ? option : defaultImageSeconds;
  let total = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    try {
      s = Number(perImage(i));
    } catch {
      s = 0;
    }
    if (s > 0 && Number.isFinite(s)) total += s;
  }
  return total;
}

function roundMinutes(minutes: number, mode: Rounding | undefined): number {
  if (!(minutes > 0)) return 0;
  // Ignore float noise, so 2.0000000001 is 2 and not 3.
  const m = Math.round(minutes * 1e6) / 1e6;
  const r = mode === "down" ? Math.floor(m) : mode === "nearest" ? Math.round(m) : Math.ceil(m);
  return Math.max(r, 1);
}

/**
 * Formats minutes for display.
 *
 * - 0 (or less, or not a number): "0 min read"
 * - more than 0 and less than 1: "< 1 min read"
 * - 1 to 59: "5 min read" (fractions are rounded up)
 * - 60 and more: "1 hr read", "1 hr 5 min read", "2 hr 30 min read"
 */
export function formatDuration(minutes: number): string {
  if (typeof minutes !== "number" || !(minutes > 0) || minutes === Infinity) return "0 min read";
  if (minutes < 1) return "< 1 min read";
  const m = Math.ceil(Math.round(minutes * 1e6) / 1e6);
  if (m < 60) return `${m} min read`;
  const hours = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${hours} hr read` : `${hours} hr ${rest} min read`;
}

function empty(): MinreadResult {
  return { text: "0 min read", minutes: 0, time: 0, words: 0, images: 0 };
}

function compute(input: unknown, options: MinreadOptions): MinreadResult {
  const raw = toText(input);
  const source = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const text = source.indexOf("\r") >= 0 ? source.replace(/\r\n?/g, "\n") : source;

  const format = options.format && options.format !== "auto" ? options.format : detectFormat(text);
  const found: Collected = { images: 0, code: [] };
  const prose = format === "markdown" ? markdownToText(text, found) : format === "html" ? htmlToText(text, found) : text;

  const counts = count(prose);
  const codeText = found.code.join("\n");
  let codeLines = 0;
  if (codeText) for (const line of codeText.split("\n")) if (line.trim()) codeLines++;
  const codeCounts = options.code === false ? { words: 0, chars: 0 } : count(codeText);

  const seconds = options.images === false ? 0 : imageSeconds(found.images, options.imageSeconds);
  const minutes =
    counts.words / rate(options.wordsPerMinute, DEFAULT_WPM) +
    counts.chars / rate(options.charsPerMinute, DEFAULT_CPM) +
    (codeCounts.words + codeCounts.chars) / rate(options.codeWordsPerMinute, DEFAULT_CODE_WPM) +
    seconds / 60;

  let shown = roundMinutes(minutes, options.round);
  if (typeof options.minMinutes === "number" && options.minMinutes > shown && Number.isFinite(options.minMinutes)) {
    shown = options.minMinutes;
  }

  let label = shown === 0 ? "0 min read" : formatDuration(shown);
  if (typeof options.label === "string") label = `${shown} ${options.label}`;
  if (typeof options.formatText === "function") {
    try {
      label = String(options.formatText(shown));
    } catch {
      // Keep the default text.
    }
  }

  const result: MinreadResult = {
    text: label,
    minutes,
    time: Math.round(minutes * 60000),
    words: counts.words + counts.chars,
    images: found.images,
  };
  if (codeLines > 0) result.codeLines = codeLines;
  return result;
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
    return compute(input, options && typeof options === "object" ? options : {});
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
