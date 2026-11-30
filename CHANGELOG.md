# Changelog

## 1.1.1

No changes to how the library behaves; upgrading is safe.

- A live demo you can try in the browser: https://ckgiri.github.io/minread/, linked from the README.

## 1.1.0

New entry points for remark, rehype, MDX and React. `minread()` and its results are unchanged, and the main entry still has no dependencies and imports nothing from React or unified.

- `minread/remark`: `remarkMinread(options)`, a remark plugin that measures the parsed Markdown or MDX tree. Code blocks count as code, images as images, and inline code as text. Front matter, HTML comments, link definitions, autolink URLs and MDX imports, exports and `{expressions}` are not read; text inside MDX JSX elements is. Front matter is skipped even without a front matter plugin.
- `minread/rehype`: `rehypeMinread(options)`, the same for HTML trees: `<pre>` counts as code, `<img>` as images, and `<script>`, `<style>`, `<noscript>`, comments and hidden elements are not read.
- Both plugins put the result on `file.data.minread` (change the key with `dataKey`), and its `text` on `file.data.astro.frontmatter.minutesRead` in Astro, and on `file.data.matter.minutesRead` or `file.data.frontmatter.minutesRead` when front matter is already there, as with next-mdx-remote's `parseFrontmatter`. Change the field with `frontmatterKey`, or turn it off with `false`.
- `minreadMdast(tree, options)` and `minreadHast(tree, options)` measure a tree you already have.
- `minread/react`: `<ReadingTime source={text} />` and `useReadingTime(text, options)`. React is an optional peer dependency, needed only for this entry. Works in React Server Components.
- For the same Markdown document, the plugins give the same result as `minread(markdown)`. For MDX they read less: imports, exports and expressions are not counted.
- The plugins never throw, handle trees of any depth without recursion, and stay linear.

## 1.0.1

No changes to how the library behaves; upgrading is safe.

- README: a picture of the library in action, and links to the new contributing guide, Discussions and Code of Conduct.
- The project is open to contributors: contributing guide, code of conduct, security policy, and issue and pull request templates.
- Added a GitHub Actions workflow that publishes new versions to npm with provenance.

## 1.0.0

First stable release. minread estimates reading time for text, Markdown and HTML.

- `minread(input, options)`: returns `{ text, minutes, time, words, images, codeLines? }`, e.g. `text: "3 min read"`. Also exported as `readingTime` and as the default export. Never throws.
- Unicode-aware word count. Chinese, Japanese, Korean, Thai, Lao, Khmer and Myanmar are counted per character, at `charsPerMinute` (500). Hindi and other space-separated scripts count as words. Emoji are not counted.
- Markdown: skips YAML and TOML front matter, reads link text but not URLs, counts images, and ignores headings, emphasis, quotes, list markers, task boxes, tables and footnote markers.
- HTML: removes scripts, styles, comments and similar elements, strips tags, decodes entities and counts `<img>` tags.
- Format detection with `format: "auto"`, or set `"text"`, `"markdown"` or `"html"`.
- Code blocks (fenced, indented and `<pre>`) read at `codeWordsPerMinute` (100), or left out with `code: false`.
- Image time like Medium: 12 seconds for the first image, then one second less each, down to 3. Change it with `imageSeconds`, or turn it off with `images: false`.
- Options: `wordsPerMinute`, `round` (`"up"`, `"nearest"`, `"down"`), `minMinutes`, `label` and `formatText` for other languages.
- Helpers: `countWords`, `formatDuration` ("1 hr 5 min read" for long texts) and `detectFormat`.
- Linear time: 1 MB of Markdown in about 35 ms, and inputs built to be slow stay fast.

## 0.0.1

- Name reservation on npm. No working code.
