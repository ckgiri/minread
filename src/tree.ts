import type { MinreadOptions, MinreadResult } from "./core";
import { frontMatterEnd } from "./markdown";

/**
 * Small local types for unist trees (mdast, hast, MDX) and vfiles, so the
 * plugins need no packages at runtime or for their types.
 */

export interface TreeNode {
  type: string;
  value?: unknown;
  url?: unknown;
  /** hast elements. */
  tagName?: unknown;
  /** hast element attributes. */
  properties?: { hidden?: unknown; className?: unknown } | undefined;
  /** MDX JSX elements. */
  name?: unknown;
  children?: TreeNode[];
  position?: { start?: { offset?: number | undefined }; end?: { offset?: number | undefined } } | undefined;
}

export interface TreeFile {
  /** The source document, used to find front matter. */
  value?: unknown;
  /** Where plugins share results. */
  data?: unknown;
}

export interface PluginOptions extends Omit<MinreadOptions, "format"> {
  /** Key in `file.data` for the result. Default "minread". */
  dataKey?: string;
  /**
   * Key for `text` in front matter objects: `file.data.astro.frontmatter`
   * (Astro), and `file.data.matter` or `file.data.frontmatter` when another
   * tool has already put an object there. Default "minutesRead". `false` turns this off.
   */
  frontmatterKey?: string | false;
}

/**
 * The source text of the file, when it is a string. A byte-order mark is
 * removed, as parsers do before they count positions.
 */
export function sourceOf(file: TreeFile | undefined): string {
  const value = file && typeof file.value === "string" ? file.value : "";
  return value.charCodeAt(0) === 0xfeff ? value.slice(1) : value;
}

/**
 * Offset where front matter ends in the file's source, so the nodes a parser
 * made from it (a thematic break and a heading, without a front matter
 * plugin) can be skipped. To be sure the tree was parsed from this source,
 * one top-level node must end where the front matter ends. Otherwise 0.
 */
export function matterEnd(source: string, tree: TreeNode): number {
  const end = source ? frontMatterEnd(source) : 0;
  if (end <= 0 || !Array.isArray(tree.children)) return 0;
  for (const child of tree.children) {
    const offset = child && child.position?.end?.offset;
    if (typeof offset !== "number") continue;
    if (offset === end || offset === end - 1) return end;
    if (offset > end) break;
  }
  return 0;
}

/** True when the node starts inside the front matter. */
export function inMatter(node: TreeNode, end: number): boolean {
  if (end <= 0) return false;
  const offset = node.position?.start?.offset;
  return typeof offset === "number" && offset < end;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Puts the result on `file.data[dataKey]` and the text on front matter objects. */
export function store(file: TreeFile | undefined, result: MinreadResult, options: PluginOptions): void {
  if (!file || (typeof file !== "object" && typeof file !== "function")) return;
  if (!isObject(file.data)) file.data = {};
  const data = file.data as Record<string, unknown>;
  const key = typeof options.dataKey === "string" && options.dataKey ? options.dataKey : "minread";
  data[key] = result;

  const field = options.frontmatterKey === undefined ? "minutesRead" : options.frontmatterKey;
  if (typeof field !== "string" || !field) return;
  const astro = data.astro;
  if (isObject(astro)) {
    if (!isObject(astro.frontmatter)) astro.frontmatter = {};
    (astro.frontmatter as Record<string, unknown>)[field] = result.text;
  }
  if (isObject(data.matter)) data.matter[field] = result.text;
  if (isObject(data.frontmatter)) data.frontmatter[field] = result.text;
}
