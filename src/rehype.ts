import { type MinreadResult, type Parts, cleanOptions, empty, timeParts } from "./core";
import { type Collected, INLINE_TAGS, htmlToText } from "./html";
import { type PluginOptions, type TreeFile, type TreeNode, inMatter, matterEnd, sourceOf, store } from "./tree";

export type { MinreadOptions, MinreadResult } from "./core";
export type { PluginOptions, TreeFile, TreeNode } from "./tree";

/** Elements left out with everything inside them, as in `minread(html)`. */
const SKIP_TAGS = new Set(["script", "style", "noscript", "template", "head", "svg"]);

/** Nodes left out: comments, the doctype and MDX expressions and imports. */
const SKIP = new Set(["comment", "doctype", "mdxjsEsm", "mdxFlowExpression", "mdxTextExpression"]);

/** The text inside a node, for `<pre>` blocks. */
function textContent(node: TreeNode): string {
  const out: string[] = [];
  const stack: TreeNode[] = [node];
  const seen = new Set<TreeNode>();
  while (stack.length > 0) {
    const n = stack.pop();
    if (!n || typeof n !== "object" || seen.has(n)) continue;
    seen.add(n);
    if (n.type === "text" && typeof n.value === "string") out.push(n.value);
    else if (Array.isArray(n.children)) for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i] as TreeNode);
  }
  return out.join("");
}

function tagOf(node: TreeNode): string {
  if (node.type === "element") return typeof node.tagName === "string" ? node.tagName.toLowerCase() : "";
  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    return typeof node.name === "string" ? node.name.toLowerCase() : "";
  }
  return "";
}

/**
 * True for elements no reader sees: the `hidden` attribute, or the
 * `sr-only` class that remark-rehype gives the "Footnotes" label.
 */
function hidden(node: TreeNode): boolean {
  const p = node.properties;
  if (!p || typeof p !== "object") return false;
  if (p.hidden === true || p.hidden === "") return true;
  const c = p.className;
  return Array.isArray(c) ? c.indexOf("sr-only") >= 0 : c === "sr-only";
}

/**
 * True for a link written as a Markdown autolink (`<https://example.com>`):
 * its source starts with `<` but not with an `<a` tag. Its text is a URL.
 */
function isAutolink(node: TreeNode, source: string): boolean {
  const offset = node.position?.start?.offset;
  if (!source || typeof offset !== "number" || source.charCodeAt(offset) !== 60 /* < */) return false;
  if ((source.charCodeAt(offset + 1) | 32) !== 97 /* a */) return true;
  const next = source.charCodeAt(offset + 2);
  return !(next === 62 /* > */ || next === 32 || next === 9 || next === 10 || next === 13 || next === 47 /* / */);
}

/** Pulls what a reader reads out of a hast tree. Uses a stack instead of recursion. */
function hastParts(tree: TreeNode, source = ""): Parts {
  const prose: string[] = [];
  const found: Collected = { images: 0, code: [] };
  const end = matterEnd(source, tree);
  const stack: Array<TreeNode | string> = [tree];
  const seen = new Set<TreeNode>();

  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node === "string") {
      prose.push(node);
      continue;
    }
    if (!node || typeof node !== "object" || typeof node.type !== "string" || seen.has(node)) continue;
    seen.add(node);
    if (SKIP.has(node.type) || (node !== tree && inMatter(node, end))) continue;

    if (node.type === "text") {
      if (typeof node.value === "string") prose.push(node.value);
      continue;
    }
    if (node.type === "raw") {
      // Raw HTML kept by remark-rehype's allowDangerousHtml.
      if (typeof node.value === "string") prose.push(htmlToText(node.value, found));
      continue;
    }

    const tag = tagOf(node);
    if (tag === "img") {
      found.images++;
      continue;
    }
    if (SKIP_TAGS.has(tag) || hidden(node)) continue;
    if (tag === "a" && isAutolink(node, source)) continue;
    if (tag === "pre") {
      found.code.push(textContent(node));
      continue;
    }

    const children = node.children;
    if (!Array.isArray(children) || children.length === 0) {
      if (tag && !INLINE_TAGS.has(tag)) prose.push("\n");
      continue;
    }
    const block = !(INLINE_TAGS.has(tag) || node.type === "mdxJsxTextElement");
    if (block) {
      prose.push("\n");
      stack.push("\n");
    }
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i] as TreeNode);
  }

  return { prose: prose.join(""), code: found.code, images: found.images };
}

/** Reading time of a hast tree. Never throws. */
export function minreadHast(tree: unknown, options?: PluginOptions & { source?: string }): MinreadResult {
  try {
    const o = cleanOptions(options) as PluginOptions & { source?: string };
    if (!tree || typeof tree !== "object") return timeParts({ prose: "", code: [], images: 0 }, o);
    return timeParts(hastParts(tree as TreeNode, typeof o.source === "string" ? o.source : ""), o);
  } catch {
    return empty();
  }
}

/**
 * A rehype plugin that adds reading time to each file. Stores the result
 * like `remarkMinread`: on `file.data.minread`, and its `text` on
 * `file.data.astro.frontmatter.minutesRead` in Astro.
 */
export function rehypeMinread(options?: PluginOptions): (tree: TreeNode, file?: TreeFile) => void {
  const o = cleanOptions(options) as PluginOptions;
  return (tree, file) => {
    let result: MinreadResult;
    try {
      result = minreadHast(tree, { ...o, source: sourceOf(file) });
    } catch {
      result = empty();
    }
    try {
      store(file, result, o);
    } catch {
      // A frozen or odd file: nothing to store.
    }
  };
}

export default rehypeMinread;
