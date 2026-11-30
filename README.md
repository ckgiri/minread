<div align="center">

<h1>minread</h1>

<h3>Reading time for text, Markdown and HTML. "3 min read", done right.</h3>

<p>
  <a href="https://www.npmjs.com/package/minread"><img src="https://img.shields.io/npm/v/minread?color=blue" alt="npm version"></a>
  <a href="https://github.com/ckgiri/minread/actions/workflows/ci.yml"><img src="https://github.com/ckgiri/minread/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/minread?activeTab=dependencies"><img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="zero dependencies"></a>
  <a href="https://www.npmjs.com/package/minread"><img src="https://img.shields.io/npm/types/minread" alt="TypeScript types included"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/minread" alt="MIT license"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/contributions-welcome-brightgreen" alt="contributions welcome"></a>
</p>

<p>
  <a href="#installation">Installation</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#recipes">Recipes</a> ·
  <a href="#how-its-calculated">How it's calculated</a> ·
  <a href="#api">API</a> ·
  <a href="#options">Options</a> ·
  <a href="#contributing">Contributing</a>
</p>

</div>

**minread** is a lightweight, zero-dependency library that estimates how long a text takes to read. It understands Markdown and HTML, counts Chinese, Japanese, Korean and Thai by character, adds time for images and code, and gives you a ready-to-show label like "3 min read".

```js
minread(post).text
// → "3 min read"
```

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ckgiri/minread/main/docs/minread-preview-dark.png">
    <img src="https://raw.githubusercontent.com/ckgiri/minread/main/docs/minread-preview.png" alt="Code calling minread() on a post, returning 3 min read, 650 words and 2.83 minutes, next to a blog list with reading times for an English post, a long post with images and code, a Hindi post and a Chinese post." width="100%">
  </picture>
</p>

## ✨ Features

- ⏱️ **Familiar result**: `{ text, minutes, time, words }`, plus `images` and `codeLines`
- 📝 **Text, Markdown and HTML**: detects the format and skips front matter, tags, scripts and URLs
- 🌏 **CJK and Thai**: counts Chinese, Japanese, Korean and Thai by character, at their own speed
- 🔤 **Every script**: Hindi, Arabic, Cyrillic and other space-separated scripts count as words; emoji don't
- 🖼️ **Images**: adds time for each image, the way Medium does: 12 seconds, then 11, 10 ... down to 3
- 💻 **Code blocks**: read at a slower speed, or left out
- 🌐 **Any language**: write the label yourself, e.g. "3 मिनट पढ़ें"
- 🛡️ **Never throws**: `null`, numbers or broken markup give a result, not an error
- ⚡ **Fast**: linear time; 1 MB of Markdown takes about 35 ms
- 📦 **Zero dependencies**: Node.js, browsers and edge runtimes, ESM and CommonJS, with TypeScript types

## Installation

```bash
npm install minread
```

## Quick start

```js
import { minread } from "minread";

const result = minread(markdown);
// {
//   text: "4 min read",
//   minutes: 3.52,      // exact, not rounded
//   time: 211200,       // milliseconds
//   words: 702,
//   images: 2,
//   codeLines: 14       // only when there are code blocks
// }
```

`minread` is also exported as `readingTime` and as the default export. With CommonJS:

```js
const { minread } = require("minread");
```

The format is detected for you. Set it when you know it:

```js
minread("<article><p>Hello</p><img src=a.png></article>", { format: "html" });
minread(source, { format: "markdown" });
```

Change the speed, the rounding or the label:

```js
minread(text, { wordsPerMinute: 200 });
minread(text, { round: "nearest" });
minread(text, { formatText: (min) => `${min} मिनट पढ़ें` }); // "3 मिनट पढ़ें"
minread(text, { label: "min" });                           // "3 min"
```

## Recipes

**Next.js or MDX: a list of blog posts**

```js
// lib/posts.js
import fs from "node:fs/promises";
import path from "node:path";
import { minread } from "minread";

const dir = path.join(process.cwd(), "content/posts");

export async function getPosts() {
  const files = (await fs.readdir(dir)).filter((file) => file.endsWith(".mdx"));
  return Promise.all(
    files.map(async (file) => {
      const source = await fs.readFile(path.join(dir, file), "utf8");
      return {
        slug: file.replace(/\.mdx$/, ""),
        readingTime: minread(source, { format: "markdown" }).text,
      };
    }),
  );
}
```

Front matter is skipped, so you can pass the whole file.

**Astro: reading time in a content collection**

```astro
---
import { getCollection } from "astro:content";
import { minread } from "minread";

const posts = await getCollection("blog");
---
<ul>
  {posts.map((post) => (
    <li>{post.data.title} · {minread(post.body).text}</li>
  ))}
</ul>
```

**Plain Node.js: a build step**

```js
// scripts/reading-times.mjs
import fs from "node:fs/promises";
import { minread } from "minread";

const times = {};
for (const file of await fs.readdir("posts")) {
  const { text, minutes } = minread(await fs.readFile(`posts/${file}`, "utf8"));
  times[file] = { text, minutes };
}
await fs.writeFile("reading-times.json", JSON.stringify(times, null, 2));
```

**React: a "5 min read" badge**

```jsx
import { useMemo } from "react";
import { minread } from "minread";

export function ReadingTime({ content }) {
  const { text, words } = useMemo(() => minread(content), [content]);
  return <span title={`${words} words`}>{text}</span>;
}
```

## How it's calculated

```text
minutes = words              / wordsPerMinute      (230)
        + CJK/Thai characters / charsPerMinute      (500)
        + code words         / codeWordsPerMinute  (100)
        + image seconds      / 60
```

- **Words** are runs of letters and digits in any script. Apostrophes, hyphens and a few other characters inside a word keep it whole, so `don't`, `well-known`, `Node.js` and `1,000` are one word each. Emoji and punctuation are not words.
- **CJK and Thai** text has no spaces between words, so each character counts on its own. This covers Chinese, Japanese, Korean, Thai, Lao, Khmer and Myanmar.
- **Images** add 12 seconds for the first, 11 for the second, and one second less for each after that, down to 3 seconds. Ten images add 75 seconds; each image after that adds 3.
- **Code** in fenced, indented and `<pre>` blocks is read at 100 words per minute. Inline code is read as normal text.
- **Markdown**: front matter (`---` YAML or `+++` TOML) is skipped. Link text is read, URLs are not. Headings, emphasis, quotes, list markers, task boxes, tables and footnote markers are not read. HTML inside Markdown is handled as below.
- **HTML**: `<script>`, `<style>`, `<noscript>`, `<template>`, `<head>`, `<svg>` and comments are removed, tags are stripped, entities such as `&amp;` and `&#8217;` are decoded, and `<img>` tags are counted as images.

`text` uses `minutes` rounded up (or as set by `round`), with at least 1 minute when there is anything to read. Empty input gives "0 min read".

| Rounded minutes | `text` |
|---|---|
| 0 | `0 min read` |
| 1 to 59 | `1 min read` ... `59 min read` |
| 60 and more | `1 hr read`, `1 hr 5 min read`, `2 hr 30 min read` |

## API

| Function | Returns | What it does |
|---|---|---|
| `minread(input, options?)` | `{ text, minutes, time, words, images, codeLines? }` | Reading time for text, Markdown or HTML |
| `readingTime(input, options?)` | same | Another name for `minread`; also the default export |
| `countWords(input, options?)` | `number` | The `words` count alone. Takes the `format` option |
| `formatDuration(minutes)` | `string` | `0` → "0 min read", `0.4` → "< 1 min read", `4.2` → "5 min read", `65` → "1 hr 5 min read" |
| `detectFormat(input)` | `"text" \| "markdown" \| "html"` | The format `format: "auto"` would choose |

The result:

| Field | What it is |
|---|---|
| `text` | Ready to show, e.g. "3 min read" |
| `minutes` | Exact reading time in minutes, not rounded |
| `time` | Reading time in milliseconds |
| `words` | Words read, with each CJK or Thai character counted as one. Code is not included |
| `images` | Images found |
| `codeLines` | Non-empty lines in code blocks. Only present when there are code blocks |

None of the functions throw. Input that isn't a string or a number counts as empty text.

## Options

| Option | Default | What it does |
|---|---|---|
| `wordsPerMinute` | `230` | Reading speed for words |
| `charsPerMinute` | `500` | Reading speed for CJK and Thai characters |
| `codeWordsPerMinute` | `100` | Reading speed for code blocks |
| `code` | `true` | `false` leaves code blocks out of the time |
| `images` | `true` | `false` leaves images out of the time |
| `imageSeconds` | 12, 11, 10 ... 3 | Seconds per image: a number, or `(index) => seconds` with `0` for the first image |
| `format` | `"auto"` | `"auto"`, `"text"`, `"markdown"` or `"html"` |
| `round` | `"up"` | How `text` rounds `minutes`: `"up"`, `"nearest"` or `"down"` |
| `minMinutes` | none | Smallest number shown in `text`, even for empty input |
| `label` | `"min read"` | Text after the number: `{ label: "min" }` gives "3 min". Hours are not used with a custom label |
| `formatText` | none | `(minutes) => string`: builds `text` from the rounded minutes. Use it for other languages |

## Notes

- **Format detection**: text that starts with an HTML tag and has a closing tag is HTML, unless it also has Markdown headings, fences or links (many READMEs start with HTML). Otherwise, Markdown syntax makes it Markdown, a closing tag makes it HTML, and anything else is plain text. Set `format` to skip the guess.
- **Korean** uses spaces between words, but it is counted per syllable like Chinese and Japanese. This gives realistic times at 500 characters per minute.
- **`images: false` and `code: false`** change the time only. `images` and `codeLines` still report what was found.
- **Locale**: minread never guesses a language for the label. Pass `formatText` or `label` to show it in yours.
- **Speed**: every step is a single pass over the text. 1 MB of Markdown takes about 35 ms and 1 MB of HTML about 40 ms on a laptop, and inputs built to be slow (200,000 `<` characters, unclosed fences and tags) stay under 100 ms.

## Contributing

**minread is open source and contributions are welcome.** Good places to start:

- **Recipes** for more frameworks: Hugo, Eleventy, Gatsby, Docusaurus, Vue, Svelte.
- **Scripts and languages** where the count looks wrong, with an example text.
- **Markdown or HTML** that minread reads differently from what a reader sees.

```bash
git clone https://github.com/ckgiri/minread.git
cd minread
npm install
npm test
```

Please open an [issue](https://github.com/ckgiri/minread/issues) before a large change. Keep it dependency-free and linear-time.

[CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the project layout and the rules that keep minread reliable. Questions and ideas are welcome in [Discussions](https://github.com/ckgiri/minread/discussions), and everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © CK Giri
