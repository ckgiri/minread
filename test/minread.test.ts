import { describe, expect, it } from "vitest";
import minreadDefault, { countWords, detectFormat, formatDuration, minread, readingTime } from "../src/index";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i % 10}`).join(" ");

describe("plain text", () => {
  it("counts English words", () => {
    const r = minread("The quick brown fox jumps over the lazy dog.");
    expect(r.words).toBe(9);
    expect(r.minutes).toBeCloseTo(9 / 230, 10);
    expect(r.text).toBe("1 min read");
    expect(r.images).toBe(0);
    expect(r.codeLines).toBeUndefined();
  });

  it("keeps apostrophes, hyphens and numbers inside one word", () => {
    expect(countWords("don't well-known Node.js 1,000 10:30 it’s")).toBe(6);
    expect(countWords("rock 'n' roll")).toBe(3);
  });

  it("ignores punctuation and extra whitespace", () => {
    expect(countWords("  Hello,   world!  -- ... ?? \n\n\t ok  ")).toBe(3);
  });

  it("uses 230 words per minute by default", () => {
    expect(minread(words(230)).minutes).toBe(1);
    expect(minread(words(460)).text).toBe("2 min read");
  });

  it("supports a custom reading speed", () => {
    expect(minread(words(400), { wordsPerMinute: 200 }).minutes).toBe(2);
  });

  it("returns time in milliseconds", () => {
    const r = minread(words(345));
    expect(r.minutes).toBe(1.5);
    expect(r.time).toBe(90000);
  });
});

describe("rounding", () => {
  it("rounds up by default", () => {
    expect(minread(words(231)).text).toBe("2 min read");
    expect(minread(words(345)).text).toBe("2 min read");
  });

  it("rounds to the nearest minute", () => {
    expect(minread(words(345), { round: "nearest" }).text).toBe("2 min read");
    expect(minread(words(300), { round: "nearest" }).text).toBe("1 min read");
  });

  it("rounds down", () => {
    expect(minread(words(345), { round: "down" }).text).toBe("1 min read");
    expect(minread(words(470), { round: "down" }).text).toBe("2 min read");
  });

  it("shows at least 1 minute when there is anything to read", () => {
    expect(minread("Hi").text).toBe("1 min read");
    expect(minread("Hi", { round: "down" }).text).toBe("1 min read");
    expect(minread("Hi", { round: "nearest" }).text).toBe("1 min read");
  });

  it("keeps the exact minutes unrounded", () => {
    expect(minread(words(231)).minutes).toBeCloseTo(231 / 230, 12);
  });
});

describe("empty input", () => {
  it("gives 0 min read", () => {
    for (const input of ["", "   \n\t ", "!!! ... ---", "😀🎉"]) {
      const r = minread(input);
      expect(r.words).toBe(0);
      expect(r.minutes).toBe(0);
      expect(r.time).toBe(0);
      expect(r.text).toBe("0 min read");
    }
  });

  it("respects minMinutes", () => {
    expect(minread("", { minMinutes: 1 }).text).toBe("1 min read");
    expect(minread(words(230), { minMinutes: 3 }).text).toBe("3 min read");
    expect(minread(words(1000), { minMinutes: 3 }).text).toBe("5 min read");
  });
});

describe("CJK, Thai and other scripts", () => {
  it("counts Chinese per character at 500 characters per minute", () => {
    const r = minread("我爱你中国");
    expect(r.words).toBe(5);
    expect(r.minutes).toBeCloseTo(5 / 500, 12);
  });

  it("counts Japanese kana and kanji per character", () => {
    expect(countWords("日本語のテキスト")).toBe(8);
  });

  it("counts Korean per character", () => {
    expect(countWords("안녕하세요 세계")).toBe(7);
  });

  it("counts Thai per letter, not per vowel mark", () => {
    // ภาษาไทย: 7 code points, 6 letters and 0 marks; ที่: 1 letter and 2 marks.
    expect(countWords("ที่")).toBe(1);
  });

  it("mixes CJK with English", () => {
    const r = minread("Hello 世界, this is 日本語 text.");
    expect(r.words).toBe(4 + 5);
    expect(r.minutes).toBeCloseTo(4 / 230 + 5 / 500, 12);
  });

  it("counts characters outside the BMP once", () => {
    expect(countWords("𠀀𠀁")).toBe(2);
  });

  it("uses charsPerMinute", () => {
    expect(minread("我".repeat(300), { charsPerMinute: 300 }).minutes).toBe(1);
  });

  it("counts Hindi (Devanagari) as space-separated words", () => {
    expect(countWords("मैं हिंदी में पढ़ रहा हूँ।")).toBe(6);
    expect(minread("नमस्ते दुनिया").words).toBe(2);
  });

  it("counts Arabic, Cyrillic and Greek words", () => {
    expect(countWords("مرحبا بالعالم")).toBe(2);
    expect(countWords("Привет, мир")).toBe(2);
    expect(countWords("Γειά σου κόσμε")).toBe(3);
  });

  it("does not count emoji as words", () => {
    const family = [0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467].map((c) => String.fromCodePoint(c)).join("");
    expect(countWords("Hello 😀 world 🎉👍 " + family + " 🇮🇳")).toBe(2);
  });
});

describe("Markdown", () => {
  it("skips YAML front matter", () => {
    const md = "---\ntitle: My long post title\ntags: [a, b, c]\n---\n# Hello world\n\nRead [the docs](https://example.com/docs/page) now.\n";
    const r = minread(md);
    expect(r.words).toBe(6);
  });

  it("skips TOML front matter", () => {
    expect(countWords("+++\ntitle = \"x y z\"\n+++\nJust two", { format: "markdown" })).toBe(2);
  });

  it("does not treat an unclosed --- as front matter", () => {
    expect(countWords("---\nOne two three", { format: "markdown" })).toBe(3);
  });

  it("keeps link text and drops URLs", () => {
    expect(countWords("See [our guide](https://example.com/a-b/c?d=e \"Title here\") and [this][ref].\n\n[ref]: https://example.com", { format: "markdown" })).toBe(5);
  });

  it("drops autolinks and inline HTML tags", () => {
    expect(countWords("Visit <https://example.com/x> or <span class=\"x\">here</span> now", { format: "markdown" })).toBe(4);
  });

  it("counts images instead of reading them", () => {
    const r = minread("![a cat sitting](cat.png)\n\nText here.\n\n![dog](dog_(1).png \"A dog\")\n\n<img src=\"x.png\" alt=\"many alt words\">");
    expect(r.images).toBe(3);
    expect(r.words).toBe(2);
    expect(r.minutes).toBeCloseTo(2 / 230 + (12 + 11 + 10) / 60, 12);
  });

  it("counts reference-style images and images inside links", () => {
    const r = minread("[![badge](https://img.shields.io/x)](https://example.com) ![logo][l]\n\nHello", { format: "markdown" });
    expect(r.images).toBe(2);
    expect(r.words).toBe(1);
  });

  it("counts fenced code at a slower speed", () => {
    const md = "Intro text.\n\n```js\nconst a = 1;\nconst b = 2;\n```\n\nOutro text.";
    const r = minread(md);
    expect(r.words).toBe(4);
    expect(r.codeLines).toBe(2);
    expect(r.minutes).toBeCloseTo(4 / 230 + 6 / 100, 12);
  });

  it("supports ~~~ fences, longer fences and code speed", () => {
    const md = "Text\n\n~~~~\n```\nnot closed by this\n```\n~~~~\n";
    const r = minread(md, { codeWordsPerMinute: 50 });
    expect(r.words).toBe(1);
    expect(r.codeLines).toBe(3);
    expect(r.minutes).toBeCloseTo(1 / 230 + 4 / 50, 12);
  });

  it("can leave code out of the time", () => {
    const r = minread("Intro text.\n\n```\nlots of code here\n```", { code: false });
    expect(r.minutes).toBeCloseTo(2 / 230, 12);
    expect(r.codeLines).toBe(1);
  });

  it("treats an unclosed fence as code to the end", () => {
    const r = minread("Hello\n\n```\nconst x = 1\nmore code", { format: "markdown" });
    expect(r.words).toBe(1);
    expect(r.codeLines).toBe(2);
  });

  it("detects indented code blocks", () => {
    const r = minread("Para text.\n\n    let x = 1\n    let y = 2\n\nEnd.", { format: "markdown" });
    expect(r.words).toBe(3);
    expect(r.codeLines).toBe(2);
  });

  it("does not treat nested list items as code", () => {
    const r = minread("- one\n\n    - two\n    - three\n\n1. four", { format: "markdown" });
    expect(r.words).toBe(4);
    expect(r.codeLines).toBeUndefined();
  });

  it("does not read inline code spans as fences", () => {
    expect(countWords("Use ```inline``` code", { format: "markdown" })).toBe(3);
  });

  it("strips tables, headings, emphasis, quotes and lists", () => {
    const md = [
      "## Heading two {#custom-id}",
      "",
      "| Name | Age |",
      "|:-----|----:|",
      "| Alice | 30 |",
      "",
      "> Quoted *text* here",
      "",
      "1. First item",
      "2) Second **bold** item",
      "- [x] Done task",
      "* [ ] Open task",
      "",
      "Footnote here[^1].",
      "",
      "[^1]: The note.",
      "",
      "***",
    ].join("\n");
    // Heading two (2) + Name Age Alice 30 (4) + Quoted text here (3) + First item Second bold item (5)
    // + Done task Open task (4) + Footnote here (2) + The note (2) = 22
    expect(countWords(md, { format: "markdown" })).toBe(22);
  });

  it("removes HTML comments and script tags in Markdown", () => {
    expect(countWords("# Title\n\n<!-- hidden draft words -->\n\nShown text\n\n<script>var x = 1;</script>")).toBe(3);
  });

  it("reads tags inside inline code as text, not HTML", () => {
    expect(countWords("# Tags\n\nStrips `<script>` and `<style>` tags.\n\nMore words after.")).toBe(9);
  });

  it("keeps the rest of the text after an unclosed <script>", () => {
    expect(countWords("# Note\n\nNever paste a <script> tag here.\n\nThe end.", { format: "markdown" })).toBe(8);
    expect(countWords("<p>Before <style> after</p>", { format: "html" })).toBe(2);
  });

  it("decodes entities in Markdown", () => {
    expect(countWords("# Fish &amp; chips&nbsp;today")).toBe(3);
  });
});

describe("HTML", () => {
  it("removes script, style, head, noscript and template", () => {
    const html =
      "<!DOCTYPE html><html><head><title>Page title</title><style>p { color: red }</style></head>" +
      "<body><p>Hello &amp; welcome to my <b>site</b>.</p><script>var a = 1; var b = 2;</script>" +
      "<noscript>Enable JavaScript please</noscript><template><p>Hidden</p></template></body></html>";
    const r = minread(html);
    expect(r.words).toBe(5);
  });

  it("counts <img> tags as images", () => {
    const r = minread("<p>Look</p><img src='a.png' alt='an image'><IMG SRC=b.png /><picture><source srcset=x><img src=c></picture>");
    expect(r.images).toBe(3);
    expect(r.words).toBe(1);
  });

  it("decodes entities", () => {
    expect(countWords("<p>Tom&rsquo;s caf&eacute; &#72;ello &#x48;i &mdash; &lt;tag&gt;</p>")).toBe(5);
  });

  it("keeps words split by inline tags together", () => {
    expect(countWords("<p>re<b>ad</b>ing</p><p>two</p><div>three</div>")).toBe(3);
  });

  it("splits words at block tags", () => {
    expect(countWords("<p>one</p><p>two</p><li>three</li><br>four", { format: "html" })).toBe(4);
  });

  it("removes comments", () => {
    expect(countWords("<p>Hi</p><!-- hidden words here --><p>there</p>")).toBe(2);
  });

  it("counts <pre> blocks as code", () => {
    const r = minread("<p>Run this:</p><pre><code class=\"lang-sh\">npm install minread\nnpm test</code></pre>");
    expect(r.words).toBe(2);
    expect(r.codeLines).toBe(2);
    expect(r.minutes).toBeCloseTo(2 / 230 + 5 / 100, 12);
  });

  it("reads inline <code> as normal text", () => {
    const r = minread("<p>Call <code>minread()</code> here</p>");
    expect(r.words).toBe(3);
    expect(r.codeLines).toBeUndefined();
  });
});

describe("format detection", () => {
  it("detects HTML, Markdown and plain text", () => {
    expect(detectFormat("<p>Hello</p>")).toBe("html");
    expect(detectFormat("<!doctype html><html><body>Hi</body></html>")).toBe("html");
    expect(detectFormat("Some text with <b>bold</b> words")).toBe("html");
    expect(detectFormat("# Title\n\nText")).toBe("markdown");
    expect(detectFormat("---\ntitle: x\n---\nText")).toBe("markdown");
    expect(detectFormat("Read [this](https://x.y)")).toBe("markdown");
    expect(detectFormat("```\ncode\n```")).toBe("markdown");
    expect(detectFormat("- a\n- b")).toBe("markdown");
    expect(detectFormat("Just a sentence. And another one.")).toBe("text");
    expect(detectFormat("a < b and c > d")).toBe("text");
    expect(detectFormat("")).toBe("text");
    expect(detectFormat(null)).toBe("text");
  });

  it("treats a README that starts with HTML as Markdown", () => {
    const md = "<div align=\"center\">\n<h1>Name</h1>\n</div>\n\n## Install\n\n```bash\nnpm i x\n```";
    expect(detectFormat(md)).toBe("markdown");
    expect(minread(md).codeLines).toBe(1);
  });

  it("lets the format option override detection", () => {
    expect(countWords("# Title [link](https://a.b/c)", { format: "text" })).toBe(4);
    expect(countWords("# Title [link](https://a.b/c)", { format: "markdown" })).toBe(2);
    expect(countWords("<p>Hi</p>", { format: "text" })).toBe(3);
  });
});

describe("images", () => {
  const md = (n: number) => Array.from({ length: n }, (_, i) => `![img ${i}](i${i}.png)`).join("\n\n");
  const seconds = (n: number, options = {}) => minread(md(n), { format: "markdown", ...options }).minutes * 60;

  it("uses 12, 11, 10 ... seconds with a floor of 3", () => {
    expect(seconds(1)).toBeCloseTo(12, 9);
    expect(seconds(2)).toBeCloseTo(23, 9);
    expect(seconds(3)).toBeCloseTo(33, 9);
    expect(seconds(10)).toBeCloseTo(75, 9);
    expect(seconds(11)).toBeCloseTo(78, 9);
    expect(seconds(15)).toBeCloseTo(90, 9);
  });

  it("supports a fixed number of seconds", () => {
    expect(seconds(4, { imageSeconds: 5 })).toBeCloseTo(20, 9);
  });

  it("supports a function of the index", () => {
    expect(seconds(3, { imageSeconds: (i: number) => (i + 1) * 2 })).toBeCloseTo(12, 9);
  });

  it("can ignore images", () => {
    const r = minread(md(3), { images: false });
    expect(r.minutes).toBe(0);
    expect(r.images).toBe(3);
    expect(r.text).toBe("0 min read");
  });

  it("shows 1 min read for images alone", () => {
    expect(minread(md(1)).text).toBe("1 min read");
  });
});

describe("text and formatting", () => {
  it("formatText builds the text from rounded minutes", () => {
    const r = minread(words(500), { formatText: (m) => `${m} मिनट पढ़ें` });
    expect(r.text).toBe("3 मिनट पढ़ें");
  });

  it("label replaces 'min read'", () => {
    expect(minread(words(10), { label: "min" }).text).toBe("1 min");
    expect(minread(words(10), { label: "分钟阅读" }).text).toBe("1 分钟阅读");
  });

  it("shows hours for long texts", () => {
    expect(minread(words(230 * 65)).text).toBe("1 hr 5 min read");
    expect(minread(words(230 * 120)).text).toBe("2 hr read");
  });

  it("formatDuration", () => {
    expect(formatDuration(0)).toBe("0 min read");
    expect(formatDuration(-3)).toBe("0 min read");
    expect(formatDuration(Number.NaN)).toBe("0 min read");
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe("0 min read");
    expect(formatDuration(0.4)).toBe("< 1 min read");
    expect(formatDuration(1)).toBe("1 min read");
    expect(formatDuration(4.2)).toBe("5 min read");
    expect(formatDuration(59)).toBe("59 min read");
    expect(formatDuration(59.5)).toBe("1 hr read");
    expect(formatDuration(60)).toBe("1 hr read");
    expect(formatDuration(65)).toBe("1 hr 5 min read");
    expect(formatDuration(150)).toBe("2 hr 30 min read");
    expect(formatDuration("5" as unknown as number)).toBe("0 min read");
  });

  it("falls back to the default text when formatText throws", () => {
    const r = minread("Hello", {
      formatText: () => {
        throw new Error("boom");
      },
    });
    expect(r.text).toBe("1 min read");
  });
});

describe("result shape and exports", () => {
  it("has the familiar { text, minutes, time, words } shape", () => {
    const r = readingTime(words(460));
    expect(Object.keys(r).sort()).toEqual(["images", "minutes", "text", "time", "words"]);
    expect(r).toEqual({ text: "2 min read", minutes: 2, time: 120000, words: 460, images: 0 });
    expect(typeof r.text).toBe("string");
  });

  it("exports the same function three ways", () => {
    expect(readingTime).toBe(minread);
    expect(minreadDefault).toBe(minread);
  });

  it("countWords matches result.words", () => {
    const md = "# Hi there\n\n![x](y.png)\n\n```\ncode words\n```\n\n世界";
    expect(countWords(md)).toBe(minread(md).words);
    expect(countWords(md)).toBe(4);
  });
});

describe("never throws", () => {
  const inputs: unknown[] = [null, undefined, 0, 42, 3.5, Number.NaN, 10n, true, {}, [], ["a", "b"], () => 1, Symbol("x"), new Date()];

  it("handles odd input", () => {
    for (const input of inputs) {
      expect(() => minread(input)).not.toThrow();
      expect(() => countWords(input)).not.toThrow();
      expect(() => detectFormat(input)).not.toThrow();
    }
    expect(minread(null).text).toBe("0 min read");
    expect(minread(undefined).words).toBe(0);
    expect(minread(42).words).toBe(1);
  });

  it("handles odd options", () => {
    const options: unknown[] = [null, 5, "x", { wordsPerMinute: -1 }, { wordsPerMinute: 0 }, { wordsPerMinute: Number.NaN },
      { charsPerMinute: "fast" }, { format: "pdf" }, { round: "sideways" }, { imageSeconds: -4 }, { imageSeconds: () => Number.NaN },
      { imageSeconds: () => { throw new Error("x"); } }, { minMinutes: Number.NaN }, { formatText: "nope" }];
    for (const o of options) {
      const r = minread("Hello world ![x](y.png)", o as never);
      expect(typeof r.text).toBe("string");
      expect(Number.isFinite(r.minutes)).toBe(true);
    }
    expect(minread(words(230), { wordsPerMinute: -1 }).minutes).toBe(1);
  });

  it("handles a byte-order mark and Windows line endings", () => {
    const md = String.fromCharCode(0xfeff) + "---\r\ntitle: x\r\n---\r\n# Hello\r\n\r\n```\r\ncode\r\n```\r\n";
    const r = minread(md);
    expect(r.words).toBe(1);
    expect(r.codeLines).toBe(1);
  });

  it("handles lone surrogates and control characters", () => {
    expect(() => minread("abc\uD800def\u0000\u0007 ghi")).not.toThrow();
  });
});

describe("performance", () => {
  // Best of 3 runs: ignores one-off pauses (GC, a busy machine) but still catches slow algorithms.
  const time = (fn: () => void) => {
    let best = Infinity;
    for (let run = 0; run < 3; run++) {
      const start = performance.now();
      fn();
      best = Math.min(best, performance.now() - start);
    }
    return best;
  };

  it("handles a 1 MB Markdown document quickly", () => {
    const section =
      "## A section heading\n\nSome **bold** text with a [link](https://example.com/page) and `code`. " +
      "It's a well-known fact that 1,000 words take time. 日本語の文章も少し。\n\n" +
      "![image](https://example.com/a.png)\n\n```js\nconst x = 1;\nconsole.log(x);\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n";
    const doc = section.repeat(Math.ceil(1_000_000 / section.length));
    minread(doc);
    const ms = time(() => minread(doc));
    expect(ms).toBeLessThan(500);
  });

  it("handles a 1 MB HTML document quickly", () => {
    const section = "<article><h2>Title</h2><p>Some <b>bold</b> text &amp; <a href=\"/x\">a link</a>.</p><img src=a.png><pre><code>let a = 1;</code></pre><script>var x;</script></article>\n";
    const doc = "<html><body>" + section.repeat(Math.ceil(1_000_000 / section.length)) + "</body></html>";
    const ms = time(() => minread(doc));
    expect(ms).toBeLessThan(500);
  });

  it("stays fast on hostile input", () => {
    const hostile = [
      "<".repeat(200_000),
      "<a".repeat(100_000),
      "<script".repeat(50_000),
      "<pre>".repeat(50_000),
      "<!--".repeat(50_000),
      "![".repeat(100_000),
      "[".repeat(200_000),
      "](".repeat(100_000),
      "[a](".repeat(50_000) + "(".repeat(50_000),
      "```\n" + "x ".repeat(200_000),
      "```\n".repeat(100_000),
      "    code\n".repeat(50_000),
      "&#".repeat(100_000),
      "&".repeat(200_000),
      "a-".repeat(200_000),
      "a'".repeat(200_000),
      "**".repeat(100_000),
      "|".repeat(200_000),
      "---\n" + "a: b\n".repeat(50_000),
      "> ".repeat(100_000),
      "1. ".repeat(100_000),
      "\n".repeat(200_000),
      "我".repeat(200_000),
    ];
    for (const input of hostile) {
      for (const format of ["auto", "markdown", "html", "text"] as const) {
        const ms = time(() => minread(input, { format }));
        expect(ms, `${JSON.stringify(input.slice(0, 12))} as ${format}`).toBeLessThan(400);
      }
    }
  });
});
