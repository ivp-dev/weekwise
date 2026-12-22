import { getContentInlineSize, isInFlow, parsePixels } from "./utils/layoutBox";
import LayoutWatcher, { type MeasureScheduler } from "./utils/LayoutWatcher";

/** The view switch of a toolbar: the tabs, and the list shown in their place where they do not fit. */
export interface TabsParts {
  tabs: Element;
  select: Element | null;
}

/**
 * Whether the view tabs fit in one line of `toolbar` beside its other items: the date navigator
 * (or the page's content in its place) and the prev / today / next buttons. The view list is left
 * out, and the tabs are measured shown or not (out of the flow and invisible): the answer is the
 * same either way, so it does not switch back and forth. Their width changes with the language and
 * the period's heading. To the fraction of a pixel, as the flex line breaks: a line short by half a
 * pixel wraps all the same.
 */
export function tabsFit(toolbar: Element, { tabs, select }: TabsParts): boolean {
  const view = toolbar.ownerDocument.defaultView;
  const style = view?.getComputedStyle(toolbar);
  const available = getContentInlineSize(toolbar, style);
  // not laid out yet
  if (available <= 0) return true;
  const gap = parsePixels(style?.columnGap);
  let needed = tabs.getBoundingClientRect().width;
  for (const item of toolbar.children) {
    if (item === tabs || item === select) continue;
    const itemStyle = view?.getComputedStyle(item);
    // without margins: an `auto` one (the date navigator's) is the line's free room, computed
    if (isInFlow(itemStyle)) needed += item.getBoundingClientRect().width + gap;
  }
  return needed <= available;
}

/**
 * Reports on `update` and whenever `toolbar` or one of its items is resized or they change whether
 * the view tabs fit in its line (see {@link tabsFit}); nothing while there are no tabs
 * (`parts` gives `null`: a single view) or they are hidden (a narrow calendar shows the list): the
 * answer from before stands until they show again, and they show as they were.
 */
export function watchTabsFit(
  toolbar: Element,
  parts: () => TabsParts | null,
  onFit: (fit: boolean) => void,
  schedule?: MeasureScheduler
): LayoutWatcher {
  return new LayoutWatcher({
    root: toolbar,
    targets: () => [toolbar, ...toolbar.children],
    measure: () => {
      const current = parts();
      if (!current || toolbar.ownerDocument.defaultView?.getComputedStyle(current.tabs).display === "none") return;
      onFit(tabsFit(toolbar, current));
    },
    schedule,
  });
}
