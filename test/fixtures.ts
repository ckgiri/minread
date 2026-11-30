/** Realistic documents shared by the plugin tests. */

export const blogPost = `---
title: Shipping a reading-time badge
tags:
  - javascript
  - blog
date: 2026-11-30
---

# Shipping a reading-time badge

Every blog shows a **"5 min read"** label next to the title. It looks simple, but a good
estimate has to skip *front matter*, code fences, URLs and image syntax. This post walks
through the rules we use, with [the source](https://github.com/example/repo "Source") and a
few [reference links][docs].

![A blog card with a reading time](./card.png)

## How words are counted

Words are runs of letters and digits. Apostrophes and hyphens keep a word whole, so
\`don't\`, \`well-known\` and \`Node.js\` are one word each. Emoji are not words.

| Step | What happens |
|------|--------------|
| Parse | Markdown becomes a tree |
| Count | Words, characters and images |
| Format | Minutes become a label |

1. Read the file.
2. Count the words.
3. Show the label.

- [x] Front matter skipped
- [ ] Tables read cell by cell

\`\`\`js
import { minread } from "minread";

const { text } = minread(post);
console.log(text); // "3 min read"
\`\`\`

> Quotes are read like any other paragraph, and so are footnotes.[^1]

![Second image][card]

<!-- An HTML comment the reader never sees. -->

Thanks for reading! Questions go to <https://example.com/contact>.

[docs]: https://example.com/docs
[card]: ./card-2.png
[^1]: A footnote with a few more words.
`;

export const chinesePost = `---
title: 阅读时间
---

# 如何估算阅读时间

中文没有空格，所以每个汉字单独计算。一般读者每分钟大约读五百个字。

![示意图](./zh.png)

日本語の文章も一文字ずつ数えます。한국어도 음절 단위로 셉니다。

\`\`\`python
print("你好")
\`\`\`
`;

export const hindiPost = `+++
title = "पढ़ने का समय"
+++

# पढ़ने का समय

हिंदी में शब्दों के बीच स्थान होता है, इसलिए हर शब्द एक शब्द की तरह गिना जाता है।
यह लेख बताता है कि [पढ़ने का समय](https://example.com) कैसे निकाला जाता है।

* पहला बिंदु
* दूसरा बिंदु

![चित्र](./hi.png)
`;

export const mdxPost = `import { Chart } from "./chart";

export const meta = { title: "MDX post" };

# An MDX post

Some text with a {props.value} expression and a <Highlight color="red">highlighted phrase</Highlight>.

<Chart data={[1, 2, 3]} />

<Callout type="note">
  A callout with **two** sentences inside. It counts like a paragraph.
</Callout>

<img src="./chart.png" alt="A chart" />

\`\`\`ts
const answer: number = 42;
\`\`\`
`;

export const htmlPage = `<!doctype html>
<html>
<head><title>Not read</title><style>body { color: red }</style></head>
<body>
<article>
  <h1>An HTML article</h1>
  <p>This paragraph has <strong>bold</strong> text, a <a href="https://example.com">link</a> and an entity &amp; more.</p>
  <img src="a.png" alt="One">
  <p>Wo<b>rd</b>s split by inline tags stay whole.</p>
  <pre><code>const x = 1;
const y = 2;</code></pre>
  <!-- a comment -->
  <script>console.log("not read")</script>
  <noscript>Turn on JavaScript</noscript>
  <p>Chinese: 你好世界 and Hindi: नमस्ते दुनिया.</p>
  <figure><img src="b.png" alt="Two"><figcaption>A caption is read.</figcaption></figure>
</article>
</body>
</html>`;
