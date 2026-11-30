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
| [src/index.ts](src/index.ts) | The public API: options, rounding, `formatDuration`, `detectFormat` |
| [src/count.ts](src/count.ts) | Word and character counting by script |
| [src/markdown.ts](src/markdown.ts) | Markdown: syntax, front matter, code blocks and images |
| [src/html.ts](src/html.ts) | HTML: tags, scripts and styles, entities, code and images |
| [test/minread.test.ts](test/minread.test.ts) | Tests |

## Rules that keep minread reliable

1. **Count what a reader reads.** Syntax, tags and link URLs aren't read; link text is.
2. **Every script counts fairly.** Test languages with real sample text. Scripts without spaces between words are counted per character.
3. **Stay linear.** One pass over the text; hostile-input tests must stay fast.
4. **Keep the result shape.** `{ text, minutes, time, words }` stays compatible. Add fields, don't change them.
5. **Never throw.**
6. **No escape sequences for invisible characters.** Write them as numeric code points (`String.fromCodePoint(0x200b)`, `cp === 0x202e`). Escapes have a way of turning into the real, invisible characters in source files.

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
