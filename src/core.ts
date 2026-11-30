import { count } from "./count";

/**
 * Timing shared by every entry: `minread()` and the remark and rehype
 * plugins all extract { prose, code, images } in their own way, then call
 * `timeParts`.
 */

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

/** What a reader reads, already pulled out of the document. */
export interface Parts {
  /** Readable text. Separate blocks with a space or a newline. */
  prose: string;
  /** Code blocks, as plain text. */
  code: string[];
  /** Images found. */
  images: number;
}

const DEFAULT_WPM = 230;
const DEFAULT_CPM = 500;
const DEFAULT_CODE_WPM = 100;

/** Medium-style image time: 12 s for the first image, then one second less each, down to 3 s. */
const defaultImageSeconds = (index: number): number => Math.max(12 - index, 3);

function rate(value: unknown, fallback: number): number {
  return typeof value === "number" && value > 0 && Number.isFinite(value) ? value : fallback;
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

export function empty(): MinreadResult {
  return { text: "0 min read", minutes: 0, time: 0, words: 0, images: 0 };
}

export function cleanOptions(options: unknown): MinreadOptions {
  return options && typeof options === "object" ? (options as MinreadOptions) : {};
}

/** Reading time for text, code and images that were already extracted. */
export function timeParts(parts: Parts, options: MinreadOptions): MinreadResult {
  const counts = count(parts.prose);
  const codeText = parts.code.join("\n");
  let codeLines = 0;
  if (codeText) for (const line of codeText.split("\n")) if (line.trim()) codeLines++;
  const codeCounts = options.code === false ? { words: 0, chars: 0 } : count(codeText);

  const seconds = options.images === false ? 0 : imageSeconds(parts.images, options.imageSeconds);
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
    images: parts.images,
  };
  if (codeLines > 0) result.codeLines = codeLines;
  return result;
}
