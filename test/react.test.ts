import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { minread } from "../src/index";
import ReadingTimeDefault, { ReadingTime, useReadingTime } from "../src/react";
import { blogPost, chinesePost } from "./fixtures";

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("<ReadingTime>", () => {
  it("renders the text in a span", () => {
    expect(render(createElement(ReadingTime, { source: blogPost }))).toBe(`<span>${minread(blogPost).text}</span>`);
  });

  it("renders another element with extra props", () => {
    const html = render(createElement(ReadingTime, { source: "Hello world", as: "time", className: "muted", title: "2 words" }));
    expect(html).toBe('<time class="muted" title="2 words">1 min read</time>');
  });

  it("passes options", () => {
    const html = render(createElement(ReadingTime, { source: chinesePost, options: { formatText: (m: number) => `${m} 分钟` } }));
    expect(html).toBe("<span>1 分钟</span>");
  });

  it("renders a function child from the result", () => {
    const html = render(createElement(ReadingTime, { source: "one two three", children: (r: { words: number }) => `${r.words} words` }));
    expect(html).toBe("<span>3 words</span>");
  });

  it("never throws", () => {
    expect(render(createElement(ReadingTime, { source: null }))).toBe("<span>0 min read</span>");
    const throwing = () => {
      throw new Error("boom");
    };
    expect(render(createElement(ReadingTime, { source: "Hi", children: throwing }))).toBe("<span>1 min read</span>");
  });

  it("is the default export", () => {
    expect(ReadingTimeDefault).toBe(ReadingTime);
  });
});

describe("useReadingTime", () => {
  it("returns the minread result", () => {
    let seen: unknown;
    function Probe() {
      seen = useReadingTime(blogPost, { wordsPerMinute: 200 });
      return null;
    }
    render(createElement(Probe));
    expect(seen).toEqual(minread(blogPost, { wordsPerMinute: 200 }));
  });
});
