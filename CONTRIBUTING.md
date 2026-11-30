# Contributing to minread

Thanks for helping! minread estimates reading time for text, Markdown and HTML. Every language, recipe and test case added makes "5 min read" more accurate for everyone.

Have a question or an idea? Start a [discussion](https://github.com/ckgiri/minread/discussions).

## Ways to contribute

| You can… | How |
|---|---|
| Report a count that looks wrong | [Open a "Count looks wrong" issue](https://github.com/ckgiri/minread/issues/new?template=count-looks-wrong.yml) with a sample text |
| Improve a language or script | Open a PR with real sample text in the tests |
| Add a recipe (Hugo, Eleventy, Gatsby, Docusaurus, Vue, Svelte…) | Recipes go in the README |
| Suggest an option | [Open a feature request](https://github.com/ckgiri/minread/issues/new?template=feature-request.yml) |
| Improve the docs | Typos, clearer wording, better examples. Small PRs are welcome without an issue |

New here? Look for issues labelled [good first issue](https://github.com/ckgiri/minread/labels/good%20first%20issue).

## Set up

You need Node.js 18 or later.

```bash
git clone https://github.com/ckgiri/minread.git
cd minread
npm install
npm test           # all tests
npm run typecheck  # TypeScript
npm run build      # builds dist/
```

## Project layout

| Path | What's in it |
|---|---|
| [src/index.ts](src/index.ts) | The main entry (`minread`): `minread`, `countWords`, `detectFormat` |
| [src/core.ts](src/core.ts) | Options, result type, timing, rounding and `formatDuration`, shared by every entry |
| [src/count.ts](src/count.ts) | Word and character counting by script |
| [src/markdown.ts](src/markdown.ts) | Markdown: syntax, front matter, code blocks and images |
| [src/html.ts](src/html.ts) | HTML: tags, scripts and styles, entities, code and images |
| [src/remark.ts](src/remark.ts) | `minread/remark`: the remark plugin and `minreadMdast` (Markdown and MDX trees) |
| [src/rehype.ts](src/rehype.ts) | `minread/rehype`: the rehype plugin and `minreadHast` (HTML trees) |
| [src/tree.ts](src/tree.ts) | Shared by the plugins: local tree types, front matter, where results are stored |
| [src/react.ts](src/react.ts) | `minread/react`: `<ReadingTime>` and `useReadingTime` |
| [test/minread.test.ts](test/minread.test.ts) | Tests for the main entry |
| [test/plugins.test.ts](test/plugins.test.ts) | Plugin tests with real unified pipelines, compared with `minread(string)` |
| [test/react.test.ts](test/react.test.ts) | React tests, rendered on the server |
| [test/fixtures.ts](test/fixtures.ts) | Realistic documents shared by the tests |

The main entry must stay free of React and unified imports. The plugins never import unified, remark, rehype or their types at runtime; those packages are dev dependencies for the tests only. React is an optional peer dependency used only by `minread/react`.

## Rules that keep minread reliable

1. **Count what a reader reads.** Syntax, tags and link URLs aren't read; link text is.
2. **Every script counts fairly.** Test languages with real sample text. Scripts without spaces between words are counted per character.
3. **Stay linear.** One pass over the text; hostile-input tests must stay fast.
4. **Keep the result shape.** `{ text, minutes, time, words }` stays compatible. Add fields, don't change them.
5. **Never throw.**
6. **No escape sequences for invisible characters.** Write them as numeric code points (`String.fromCodePoint(0x200b)`, `cp === 0x202e`). Escapes have a way of turning into the real, invisible characters in source files.
7. **Plugins match the string.** For the same Markdown document, the remark and rehype plugins give the same result as `minread(markdown)`. A change to one side needs the same change, or a test that explains the difference, on the other.

## Tests

For every change, add:

- the new case with real sample text,
- a near miss that must not change,
- and, for parser changes, a hostile input in the speed tests.

Run `npm test` and `npm run typecheck` before opening a PR.

## Pull requests

- Keep each PR focused on one thing; several small PRs beat one large one.
- Describe what changed and why, with an example input and output.
- All checks must pass: CI runs the type check, tests and build on Node 18, 20, 22 and 24.
- Don't bump the version or edit the changelog; that happens at release time.

## Releases

A maintainer adds a section for the new version at the top of [CHANGELOG.md](CHANGELOG.md), bumps the version and publishes to npm.

## Code of conduct

Be kind and assume good intent. Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).
