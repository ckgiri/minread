import type { Root as HastRoot } from "hast";
import type { Nodes, Root } from "mdast";
import type {} from "mdast-util-mdx";
import rehypeParse from "rehype-parse";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { type Plugin, unified } from "unified";
import { VFile } from "vfile";
import { describe, expect, it } from "vitest";
import { type MinreadResult, minread } from "../src/index";
import rehypeMinreadDefault, { minreadHast, rehypeMinread } from "../src/rehype";
import remarkMinreadDefault, { type PluginOptions, minreadMdast, remarkMinread } from "../src/remark";
import { blogPost, chinesePost, hindiPost, htmlPage, mdxPost } from "./fixtures";

const MDX_NODES: Array<Nodes["type"]> = ["mdxJsxFlowElement", "mdxJsxTextElement", "mdxFlowExpression", "mdxTextExpression", "mdxjsEsm"];

/** Runs a real pipeline: remark-parse, GFM, optional extras, then the plugin. */
async function remark(doc: string, options: { frontmatter?: boolean; mdx?: boolean; plugin?: PluginOptions } = {}) {
  const processor = unified().use(remarkParse).use(remarkGfm);
  if (options.frontmatter) processor.use(remarkFrontmatter, ["yaml", "toml"]);
  if (options.mdx) processor.use(remarkMdx);
  processor.use(remarkMinread, options.plugin);
  const file = new VFile(doc);
  await processor.run(processor.parse(file), file);
  return file;
}

const resultOf = (file: VFile) => file.data.minread as MinreadResult;

/** remark-parse, then remark-rehype, then the rehype plugin. */
async function rehypeFromMarkdown(doc: string, mdx = false) {
  const processor = unified().use(remarkParse).use(remarkGfm);
  if (mdx) processor.use(remarkMdx);
  const file = new VFile(doc);
  const mdast = await processor.run(processor.parse(file), file);
  const toHast = unified().use(remarkRehype, { allowDangerousHtml: true, passThrough: MDX_NODES }).use(rehypeMinread);
  await toHast.run(mdast as Root, file);
  return file;
}

const realistic = { blogPost, chinesePost, hindiPost };

describe("remarkMinread matches minread(markdown)", () => {
  for (const [name, doc] of Object.entries(realistic)) {
    it(`gives the same result for ${name} with remark-frontmatter`, async () => {
      const file = await remark(doc, { frontmatter: true });
      expect(resultOf(file)).toEqual(minread(doc, { format: "markdown" }));
    });

    it(`skips front matter without remark-frontmatter for ${name}`, async () => {
      const file = await remark(doc);
      expect(resultOf(file)).toEqual(minread(doc, { format: "markdown" }));
    });
  }

  it("counts front matter, code, images, links, tables, CJK and Hindi as expected", async () => {
    const blog = resultOf(await remark(blogPost));
    expect(blog).toMatchObject({ words: 140, images: 2, codeLines: 3, text: "2 min read" });
    const zh = resultOf(await remark(chinesePost));
    expect(zh).toMatchObject({ images: 1, codeLines: 1 });
    expect(zh.words).toBeGreaterThan(50);
    const hi = resultOf(await remark(hindiPost));
    expect(hi).toMatchObject({ words: 37, images: 1 });
  });

  it("does not read front matter when the tree has no yaml node", async () => {
    const doc = "---\ntitle: A very long title with many many words\ntags:\n  - one\n  - two\n---\n\nOne two three.";
    expect(resultOf(await remark(doc)).words).toBe(3);
  });

  it("skips nothing when the tree was parsed from other text", () => {
    const tree = unified().use(remarkParse).parse("One two three four.");
    expect(minreadMdast(tree, { source: "---\ntitle: x\n---\nother" }).words).toBe(4);
  });

  it("handles Windows line endings and a byte-order mark", async () => {
    const doc = String.fromCodePoint(0xfeff) + "---\r\ntitle: Many words here\r\n---\r\n\r\nOne two three.\r\n";
    expect(resultOf(await remark(doc)).words).toBe(3);
  });
});

describe("remarkMinread details", () => {
  it("reads inline code as text and code blocks as code", () => {
    const tree = unified().use(remarkParse).parse("Use `npm install` now.\n\n```\na b\nc\n```\n\n    indented code\n");
    const r = minreadMdast(tree);
    expect(r.words).toBe(4);
    expect(r.codeLines).toBe(3);
  });

  it("drops autolinks, reads link text, skips definitions and footnote references", async () => {
    const doc = "See [the docs][d] and <https://example.com/a/b>.[^1]\n\n[d]: https://example.com\n[^1]: Note text.";
    const r = resultOf(await remark(doc));
    expect(r.words).toBe(minread(doc, { format: "markdown" }).words);
    expect(r.words).toBe(6);
  });

  it("removes comments and scripts, strips tags and counts <img> in raw HTML", () => {
    const md = '<!-- hidden words -->\n\nRe<b>ad</b> this.\n\n<script>\nnot read\n</script>\n\n<img src="a.png">\n';
    const r = minreadMdast(unified().use(remarkParse).parse(md));
    expect(r.words).toBe(2);
    expect(r.images).toBe(1);
  });

  it("keeps words split by emphasis together", () => {
    expect(minreadMdast(unified().use(remarkParse).parse("un*believ*able and **bold**")).words).toBe(3);
  });

  it("splits words at block boundaries", () => {
    const md = "# Title\nParagraph\n\n| a | b |\n|---|---|\n| c | d |\n\n- one\n- two";
    expect(minreadMdast(unified().use(remarkParse).use(remarkGfm).parse(md)).words).toBe(8);
  });

  it("walks MDX JSX children and ignores imports, exports, expressions and attributes", async () => {
    const r = resultOf(await remark(mdxPost, { mdx: true }));
    // "An MDX post" (3) + "Some text with a expression and a highlighted phrase" (9)
    // + "A callout with two sentences inside. It counts like a paragraph." (11)
    expect(r.words).toBe(23);
    expect(r.images).toBe(1);
    expect(r.codeLines).toBe(1);
    // minread(string) reads the import, export and expression text too; the plugin does not.
    expect(minread(mdxPost).words).toBeGreaterThan(r.words);
  });

  it("supports the usual options", async () => {
    const doc = "word ".repeat(460) + "\n\n![a](a.png)";
    const file = await remark(doc, { plugin: { wordsPerMinute: 460, images: false, label: "min" } });
    expect(resultOf(file)).toMatchObject({ text: "1 min", minutes: 1, images: 1 });
  });

  it("is a plain function returning a transformer, also the default export", () => {
    expect(remarkMinreadDefault).toBe(remarkMinread);
    const file: { data?: Record<string, unknown> } = {};
    const tree = { type: "root", children: [{ type: "paragraph", children: [{ type: "text", value: "Hello there" }] }] };
    remarkMinread()(tree, file);
    expect(file.data?.minread).toMatchObject({ words: 2, text: "1 min read" });
  });

  it("has types that unified accepts", () => {
    const plugin: Plugin<[PluginOptions?], Root> = remarkMinread;
    expect(typeof plugin).toBe("function");
  });
});

describe("where the result is stored", () => {
  async function run(data: Record<string, unknown>, options?: PluginOptions) {
    const processor = unified().use(remarkParse).use(remarkMinread, options);
    const file = new VFile({ value: "Hello world", data });
    await processor.run(processor.parse(file), file);
    return file;
  }

  it("stores the result on file.data.minread", async () => {
    expect(resultOf(await remark("Hello world"))).toEqual(minread("Hello world"));
  });

  it("uses a custom dataKey", async () => {
    const file = await remark("Hello world", { plugin: { dataKey: "readingTime" } });
    expect(file.data.readingTime).toMatchObject({ words: 2 });
    expect(file.data.minread).toBeUndefined();
  });

  it("sets minutesRead in Astro's front matter", async () => {
    const file = await run({ astro: { frontmatter: { title: "Hi" } } });
    expect(file.data.astro).toEqual({ frontmatter: { title: "Hi", minutesRead: "1 min read" } });
  });

  it("creates Astro's front matter object when it is missing", async () => {
    const file = await run({ astro: {} });
    expect(file.data.astro).toEqual({ frontmatter: { minutesRead: "1 min read" } });
  });

  it("sets the key on file.data.matter and file.data.frontmatter only when they exist", async () => {
    const file = await run({ matter: { title: "Hi" }, frontmatter: {} }, { frontmatterKey: "readTime" });
    expect(file.data.matter).toEqual({ title: "Hi", readTime: "1 min read" });
    expect(file.data.frontmatter).toEqual({ readTime: "1 min read" });

    const plain = await remark("Hello world");
    expect(plain.data.matter).toBeUndefined();
    expect(plain.data.frontmatter).toBeUndefined();
    expect(plain.data.astro).toBeUndefined();
  });

  it("frontmatterKey: false leaves front matter alone", async () => {
    const file = await run({ astro: { frontmatter: {} } }, { frontmatterKey: false });
    expect(file.data.astro).toEqual({ frontmatter: {} });
    expect(resultOf(file)).toMatchObject({ words: 2 });
  });
});

describe("rehypeMinread", () => {
  it("matches minread(html) on an HTML page", async () => {
    const file = new VFile(htmlPage);
    const processor = unified().use(rehypeParse).use(rehypeMinread);
    await processor.run(processor.parse(file), file);
    expect(resultOf(file)).toEqual(minread(htmlPage, { format: "html" }));
    expect(resultOf(file)).toMatchObject({ images: 2, codeLines: 2 });
  });

  for (const [name, doc] of Object.entries(realistic)) {
    it(`matches minread(markdown) after remark-rehype for ${name}`, async () => {
      expect(resultOf(await rehypeFromMarkdown(doc))).toEqual(minread(doc, { format: "markdown" }));
    });
  }

  it("walks MDX JSX elements like the remark plugin", async () => {
    const viaRehype = resultOf(await rehypeFromMarkdown(mdxPost, true));
    expect(viaRehype).toEqual(resultOf(await remark(mdxPost, { mdx: true })));
  });

  it("skips script, style, noscript, comments and hidden elements", () => {
    const html =
      '<p>One <span hidden>secret</span> two</p><script>x y</script><style>a{}</style><noscript>z</noscript><!-- c d --><h2 class="sr-only">Footnotes</h2>';
    expect(minreadHast(unified().use(rehypeParse, { fragment: true }).parse(html)).words).toBe(2);
  });

  it("keeps words split by inline tags together and splits at block tags", () => {
    const html = "<p>Wo<b>rd</b></p><p>next</p><div>a<br>b</div>";
    expect(minreadHast(unified().use(rehypeParse, { fragment: true }).parse(html)).words).toBe(4);
  });

  it("reads <pre> as code and counts <img>", () => {
    const html = "<p>Text</p><pre><code>let a = 1;\nlet b = 2;</code></pre><img src=a.png><img src=b.png>";
    const r = minreadHast(unified().use(rehypeParse, { fragment: true }).parse(html));
    expect(r).toMatchObject({ words: 1, codeLines: 2, images: 2 });
  });

  it("does not treat an HTML <a> tag as an autolink", () => {
    const html = '<p><a href="https://example.com">Link text</a> and <a>more</a></p>';
    expect(minreadHast(unified().use(rehypeParse, { fragment: true }).parse(html), { source: html }).words).toBe(4);
  });

  it("is the default export, with types that unified accepts", () => {
    expect(rehypeMinreadDefault).toBe(rehypeMinread);
    const plugin: Plugin<[PluginOptions?], HastRoot> = rehypeMinread;
    expect(typeof plugin).toBe("function");
  });
});

describe("plugins never throw", () => {
  const odd: unknown[] = [
    null,
    undefined,
    42,
    "text",
    {},
    { type: 5 },
    { type: "root", children: null },
    { type: "root", children: [null, 1, "x", { type: "text", value: 7 }, { type: "code" }, { children: [] }] },
    { type: "element", tagName: 5, properties: { className: 5 }, children: [{ type: "text", value: "ok" }] },
  ];

  it("handles odd trees", () => {
    for (const tree of odd) {
      expect(() => minreadMdast(tree)).not.toThrow();
      expect(() => minreadHast(tree)).not.toThrow();
      expect(() => remarkMinread()(tree as never, {})).not.toThrow();
      expect(() => rehypeMinread()(tree as never, undefined)).not.toThrow();
    }
    expect(minreadMdast(null)).toMatchObject({ text: "0 min read", words: 0 });
  });

  it("handles odd files and options", () => {
    const tree = { type: "root", children: [{ type: "text", value: "Hello" }] };
    expect(() => remarkMinread(null as never)(tree, null as never)).not.toThrow();
    expect(() => remarkMinread({ dataKey: 5 as never, frontmatterKey: 7 as never })(tree, { data: 3 })).not.toThrow();
    expect(() => rehypeMinread()(tree, Object.freeze({ data: Object.freeze({}) }))).not.toThrow();
    expect(() => remarkMinread()(tree, { value: 5 })).not.toThrow();
  });

  it("handles cyclic trees", () => {
    const node: { type: string; children: unknown[] } = { type: "paragraph", children: [] };
    node.children.push(node, { type: "text", value: "once" });
    expect(minreadMdast({ type: "root", children: [node] }).words).toBe(1);
    expect(minreadHast({ type: "root", children: [node] }).words).toBe(1);
  });

  it("handles very deep trees without overflowing the stack", () => {
    let tree: object = { type: "text", value: "deep" };
    for (let i = 0; i < 200000; i++) tree = { type: "emphasis", children: [tree] };
    const start = Date.now();
    expect(minreadMdast({ type: "root", children: [tree] }).words).toBe(1);
    expect(minreadHast({ type: "root", children: [tree] }).words).toBe(1);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it("stays linear on a large document", async () => {
    const doc = blogPost + "\n" + blogPost.slice(blogPost.indexOf("# ")).repeat(60);
    const tree = unified().use(remarkParse).use(remarkGfm).parse(doc);
    const start = Date.now();
    const r = minreadMdast(tree, { source: doc });
    expect(Date.now() - start).toBeLessThan(500);
    expect(r.words).toBe(minread(doc, { format: "markdown" }).words);
  });
});
