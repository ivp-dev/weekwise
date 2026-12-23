import { linkHorizontalScroll } from "@weekwise/core";

import { onResize, type ViewContext } from "../context";

/** Width of the time column when `--ww-time-column` is not set, per calendar size. */
const TIME_COLUMN_WIDTH = { regular: 64, compact: 44, narrow: 40 } as const;

/**
 * Scrolls the rows above and over the timeline (`followers`) sideways with it, and keeps for them
 * the room its scrollbar takes: they scroll as far as it does.
 */
export function linkTimelineScroll(
  ctx: ViewContext,
  root: HTMLElement,
  body: HTMLElement,
  followers: (HTMLElement | null | undefined)[]
) {
  ctx.onCleanup(linkHorizontalScroll([body, ...followers.filter((x): x is HTMLElement => Boolean(x))]));

  const fitScrollbar = () => {
    root.style.setProperty("--_ww-scrollbar", `${body.offsetWidth - body.clientWidth}px`);
  };
  ctx.onMount(fitScrollbar);
  onResize(ctx, body, fitScrollbar);
}

/**
 * Labels of the hours stay on one line ("10:00 PM", larger fonts): widens the time column when the
 * theme's `--ww-time-column` does not hold them. Measured again once the fonts are there.
 */
export function fitTimeColumn(ctx: ViewContext, root: HTMLElement) {
  const fit = () => {
    if (!root.isConnected) return;
    const needed = measureTimeLabels(root);
    if (needed === null) return;
    // only now, with nothing left to measure: a timeline laid out narrower would lose the end of its scroll
    root.style.removeProperty("--ww-time-column");
    const base = parseFloat(getComputedStyle(root).getPropertyValue("--ww-time-column")) || TIME_COLUMN_WIDTH[ctx.size];
    if (needed > base) root.style.setProperty("--ww-time-column", `${Math.ceil(needed)}px`);
  };
  ctx.onMount(fit);
  const frame = requestAnimationFrame(fit);
  void document.fonts?.ready.then(fit);
  ctx.onCleanup(() => cancelAnimationFrame(frame));
}

/** Width of the widest label of an hour, its padding included; null without a layout to measure (jsdom). */
function measureTimeLabels(root: HTMLElement): number | null {
  const range = document.createRange();
  if (typeof range.getBoundingClientRect !== "function") return null;
  let widest = 0;
  for (const label of root.querySelectorAll<HTMLElement>(".ww-dayweek__time")) {
    range.selectNodeContents(label);
    const { paddingLeft, paddingRight } = getComputedStyle(label);
    widest = Math.max(widest, range.getBoundingClientRect().width + parseFloat(paddingLeft) + parseFloat(paddingRight));
  }
  return widest;
}
