import { formatNowOffset, getNowOffset } from "@weekwise/core";

import { h } from "../../dom";
import { onMinute, type ViewContext } from "../context";
import type { TimelineModel } from "./model";

/**
 * The line of the current time across the timeline, with its mark in the `drawers` of today: one,
 * or one for each resource. It moves by the minute. Null when today is not shown.
 */
export function renderNowLine(ctx: ViewContext, model: TimelineModel, drawers: HTMLElement[]): HTMLElement | null {
  const { dateUtils, bounds } = ctx;
  if (model.todayIndex < 0) return null;

  const line = h("div", { class: "ww-now-line", "aria-hidden": "true" });
  const marked = drawers
    .filter((_, column) => model.columns[column].dayIndex === model.todayIndex)
    .map((drawer) => {
      const marker = h("div", { class: "ww-now-marker", "aria-hidden": "true" });
      const elapsed = ctx.preventOutBoundsChanges ? h("div", { class: "ww-dayweek__elapsed" }) : null;
      drawer.prepend(...[elapsed, marker].filter((x) => x !== null));
      return { drawer, marker, elapsed };
    });

  const update = () => {
    const [offset, offLimits] = getNowOffset(dateUtils, bounds);
    const px = `${offset * model.pxPerMinute}px`;
    // Outside the rendered hours: hide the line instead of pinning it to an edge.
    line.toggleAttribute("data-off-limits", offLimits);
    line.style.setProperty("--ww-now-offset", px);
    line.dataset.now = formatNowOffset(dateUtils, offset, bounds);
    for (const { drawer, marker, elapsed } of marked) {
      drawer.toggleAttribute("data-off-limits", offLimits);
      marker.style.setProperty("--ww-now-offset", px);
      if (elapsed) elapsed.style.height = px;
    }
  };
  update();
  onMinute(ctx, update);

  return line;
}
