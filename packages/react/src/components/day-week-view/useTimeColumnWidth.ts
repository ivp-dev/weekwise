import { useState, type RefObject } from "react";

import { useIsomorphicLayoutEffect } from "../../hooks";

/**
 * Width the time column needs for its labels ("10:00 PM", "下午10:00"…) on one line, or
 * `undefined` while the theme's `--ww-time-column` holds them. Measured again when the
 * labels change and once the fonts have loaded.
 */
export default function useTimeColumnWidth(
  /** The view's root, which sets `--ww-time-column` for its own content. */
  rootRef: RefObject<HTMLElement | null>,
  /** The `<time>` label elements, e.g. from `useRefList`. */
  labelsRef: { readonly current: readonly (HTMLElement | null)[] },
  labels: readonly string[],
  /** Width of the time column when `--ww-time-column` is not set. */
  defaultWidth: number
): number | undefined {
  const [width, setWidth] = useState<number>();
  // measured again only when the text of the labels changes
  const labelsKey = labels.join("|");

  useIsomorphicLayoutEffect(() => {
    let cancelled = false;

    const measure = () => {
      const root = rootRef.current;
      if (cancelled || !root) return;

      let needed = 0;
      const range = document.createRange();
      // no layout to measure (jsdom)
      if (typeof range.getBoundingClientRect !== "function") return;
      for (const label of labelsRef.current) {
        if (!label) continue;
        range.selectNodeContents(label);
        const style = getComputedStyle(label);
        const text = range.getBoundingClientRect().width;
        needed = Math.max(needed, text + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight));
      }

      // the theme's width, from outside the view: the view's root overrides the variable
      const outside = root.parentElement ?? document.body;
      const themed = parseFloat(getComputedStyle(outside).getPropertyValue("--ww-time-column"));
      const base = Number.isNaN(themed) ? defaultWidth : themed;

      setWidth(needed > base ? Math.ceil(needed) : undefined);
    };

    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      cancelled = true;
    };
  }, [defaultWidth, labelsKey, labelsRef, rootRef]);

  return width;
}
