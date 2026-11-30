import { type MinreadResult, type Parts, cleanOptions, empty, timeParts } from "./core";
import { type Collected, htmlToText } from "./html";
import { type PluginOptions, type TreeFile, type TreeNode, inMatter, matterEnd, sourceOf, store } from "./tree";

export type { MinreadOptions, MinreadResult } from "./core";
export type { PluginOptions, TreeFile, TreeNode } from "./tree";

/** Inline (phrasing) containers: their text joins the text around it, as in `re*ad*`. */
const INLINE = new Set(["emphasis", "strong", "delete", "link", "linkReference", "mdxJsxTextElement"]);

/** Nodes left out with everything inside them. */
const SKIP = new Set([
  "yaml",
  "toml",
  "definition",
  "footnoteReference",
  "mdxjsEsm",
  "mdxFlowExpression",
  "mdxTextExpression",
]);

/** JSX elements that are not read. */
const SKIP_JSX = new Set(["script", "style", "noscript", "template", "head", "svg"]);

/**
 * Pulls what a reader reads out of an mdast tree (Markdown, GFM, MDX). Uses
 * a stack instead of recursion, so deeply nested input can't overflow it.
 */
function mdastParts(tree: TreeNode, source = ""): Parts {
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
    const type = node.type;
    if (SKIP.has(type) || (node !== tree && inMatter(node, end))) continue;

    const value = typeof node.value === "string" ? node.value : "";
    if (type === "text" || type === "inlineCode" || type === "inlineMath" || type === "math") {
      prose.push(value);
      continue;
    }
    if (type === "code") {
      found.code.push(value);
      continue;
    }
    if (type === "image" || type === "imageReference") {
      found.images++;
      continue;
    }
    if (type === "html") {
      // Raw HTML in Markdown: comments and scripts removed, tags stripped, <img> counted.
      prose.push(htmlToText(value, found));
      continue;
    }
    if (type === "break") {
      prose.push("\n");
      continue;
    }
    // An autolink (<https://example.com>) is a URL, not something a reader reads.
    if (type === "link" && source) {
      const offset = node.position?.start?.offset;
      if (typeof offset === "number" && source.charCodeAt(offset) === 60 /* < */) continue;
    }
    if (type === "mdxJsxFlowElement" || type === "mdxJsxTextElement") {
      const name = typeof node.name === "string" ? node.name.toLowerCase() : "";
      if (name === "img") {
        found.images++;
        continue;
      }
      if (SKIP_JSX.has(name)) continue;
    }

    const children = node.children;
    if (!Array.isArray(children) || children.length === 0) continue;
    const block = !INLINE.has(type);
    if (block) {
      prose.push("\n");
      stack.push("\n");
    }
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i] as TreeNode);
  }

  return { prose: prose.join(""), code: found.code, images: found.images };
}

/** Reading time of an mdast tree. Never throws. */
export function minreadMdast(tree: unknown, options?: PluginOptions & { source?: string }): MinreadResult {
  try {
    const o = cleanOptions(options) as PluginOptions & { source?: string };
    if (!tree || typeof tree !== "object") return timeParts({ prose: "", code: [], images: 0 }, o);
    return timeParts(mdastParts(tree as TreeNode, typeof o.source === "string" ? o.source : ""), o);
  } catch {
    return empty();
  }
}

/**
 * A remark plugin that adds reading time to each file.
 *
 * The result goes on `file.data.minread`. Its `text` also goes on
 * `file.data.astro.frontmatter.minutesRead` in Astro, and on
 * `file.data.matter.minutesRead` or `file.data.frontmatter.minutesRead`
 * when another tool has put front matter there.
 *
 * ```js
 * unified().use(remarkParse).use(remarkMinread).use(...)
 * ```
 */
export function remarkMinread(options?: PluginOptions): (tree: TreeNode, file?: TreeFile) => void {
  const o = cleanOptions(options) as PluginOptions;
  return (tree, file) => {
    let result: MinreadResult;
    try {
      result = minreadMdast(tree, { ...o, source: sourceOf(file) });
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

export default remarkMinread;
