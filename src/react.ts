import { type ElementType, type ReactNode, createElement, useMemo } from "react";
import { type MinreadOptions, type MinreadResult, minread } from "./index";

export type { MinreadOptions, MinreadResult } from "./index";

/**
 * Reading time of `text`, computed again only when the text or an option
 * changes. Options can be written inline: they are compared one by one.
 */
export function useReadingTime(text: unknown, options?: MinreadOptions): MinreadResult {
  const o = options && typeof options === "object" ? options : {};
  return useMemo(
    () => minread(text, o),
    [
      text,
      o.wordsPerMinute,
      o.charsPerMinute,
      o.codeWordsPerMinute,
      o.code,
      o.images,
      o.imageSeconds,
      o.format,
      o.round,
      o.minMinutes,
      o.label,
      o.formatText,
    ],
  );
}

export interface ReadingTimeProps {
  /** Text, Markdown or HTML to measure. */
  source: unknown;
  /** Options for `minread`. */
  options?: MinreadOptions;
  /** Element to render. Default "span". */
  as?: ElementType;
  /** Renders something other than `text` from the result, e.g. `(r) => r.words + " words"`. */
  children?: (result: MinreadResult) => ReactNode;
  /** Other props, such as `className` or `title`, go to the element. */
  [prop: string]: unknown;
}

/**
 * Shows the reading time, e.g. `<span>3 min read</span>`.
 *
 * ```jsx
 * <ReadingTime source={post.body} className="muted" />
 * ```
 */
export function ReadingTime(props: ReadingTimeProps): ReactNode {
  const { source, options, as, children, ...rest } = props;
  const result = useReadingTime(source, options);
  let content: ReactNode = result.text;
  if (typeof children === "function") {
    try {
      content = children(result);
    } catch {
      // Keep the default text.
    }
  }
  return createElement(as ?? "span", rest, content);
}

export default ReadingTime;
