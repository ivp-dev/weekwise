import { formatNowOffset, getHiddenEvents, getRevealScrollTop } from "@weekwise/core";

import { chevron, h } from "../../dom";
import { onResize, type ViewContext } from "../context";
import type { MeasuredEventData, TimelineModel } from "./model";

/**
 * Buttons at the top and bottom of each day column of the scrolled timeline `scroller`,
 * to the events above or below what is in view.
 */
export function renderHiddenEvents(ctx: ViewContext, model: TimelineModel, scroller: HTMLElement): HTMLElement {
  const { events: columns, pxPerMinute } = model;
  const cells = columns.map(() => h("div", { class: "ww-dayweek__hidden-column" }));
  // what each cell shows, so a scroll that changes nothing keeps its buttons (and hover)
  const shown = cells.map(() => "");
  const layer = h("div", { class: "ww-dayweek__hidden" }, h("div"), cells);

  const button = (events: MeasuredEventData[], direction: "above" | "below") => {
    const [nearest] = events;
    if (!nearest) return null;
    const count = direction === "above" ? ctx.messages.earlier(events.length) : ctx.messages.later(events.length);
    // a narrow column has room for a count only
    const time =
      events.length === 1 && ctx.size !== "narrow" ? formatNowOffset(ctx.dateUtils, nearest.start, ctx.bounds) : null;
    return h(
      "button",
      {
        type: "button",
        class: "ww-hidden-events",
        "data-direction": direction,
        "aria-label": time ? `${count}, ${time}` : count,
        onclick: () =>
          scroller.scrollTo({
            top: getRevealScrollTop(nearest, pxPerMinute, scroller.scrollTop, scroller.clientHeight),
            behavior: "smooth",
          }),
      },
      chevron("ww-icon ww-hidden-events__icon"),
      time ?? events.length
    );
  };

  const update = () => {
    const { scrollTop, clientHeight } = scroller;
    // no layout to measure (jsdom)
    if (clientHeight <= 0) return;
    columns.forEach((events, idx) => {
      const { above, below } = getHiddenEvents(events, pxPerMinute, scrollTop, clientHeight);
      const key = `${above.map((e) => e.key).join()}|${below.map((e) => e.key).join()}`;
      const cell = cells[idx];
      if (!cell || shown[idx] === key) return;
      shown[idx] = key;
      cell.replaceChildren(...[button(above, "above"), button(below, "below")].filter((x) => x !== null));
    });
  };

  scroller.addEventListener("scroll", update, { passive: true });
  onResize(ctx, scroller, update);
  // once the view is in the page and scrolled back to where it was
  const frame = requestAnimationFrame(update);
  ctx.onCleanup(() => cancelAnimationFrame(frame));

  return layer;
}
