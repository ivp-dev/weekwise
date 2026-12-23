import { cx } from "@weekwise/core";

import { h } from "../dom";
import { renderAllDayRow } from "./allDayRow";
import { bindEventShortcuts, onMidnight, type ViewContext } from "./context";
import { bindTimelineDragging } from "./timeline/dragging";
import { renderTimelineDrawers } from "./timeline/drawers";
import { fitTimeColumn, linkTimelineScroll } from "./timeline/fit";
import { bindTimelineGestures } from "./timeline/gestures";
import { renderTimelineGrid, renderTimelineTimes } from "./timeline/grid";
import { renderTimelineHead } from "./timeline/head";
import { renderHiddenEvents } from "./timeline/hiddenEvents";
import { createTimelineModel, type TimelineModel } from "./timeline/model";
import { renderNowLine } from "./timeline/nowLine";
import { createTimelineSurface } from "./timeline/surface";

/** Day and week timeline view: a column a day or, with resources, one for each of them a day. */
export function renderDayWeekView(ctx: ViewContext): HTMLElement {
  const model = createTimelineModel(ctx);

  const head = renderTimelineHead(ctx, model);
  const drawers = renderTimelineDrawers(ctx, model);
  const viewport = renderViewport(ctx, model, drawers);
  const body = h(
    "div",
    {
      class: "ww-dayweek__body",
      "data-ww-scroll": true,
      // without events in it to go to, the keys scroll the timeline itself
      ...(ctx.scrollable && model.events.every((events) => events.length === 0) && { tabindex: 0 }),
    },
    viewport
  );
  const hiddenEvents = ctx.scrollable ? renderHiddenEvents(ctx, model, body) : null;
  const allDayRow = ctx.allDayRow ? renderAllDayRow(ctx, model.days).element : undefined;

  const root = h(
    "div",
    {
      class: cx("ww-dayweek", ctx.scrollable && "ww-dayweek--scrollable", ctx.resourceOrder && "ww-dayweek--resources"),
      style: { "--ww-columns": model.columns.length },
    },
    head,
    allDayRow,
    h("div", { class: "ww-dayweek__main" }, body, hiddenEvents)
  );

  // the columns of many resources scroll sideways, their headings with them
  if (ctx.resourceOrder) linkTimelineScroll(ctx, root, body, [head, allDayRow, hiddenEvents]);
  fitTimeColumn(ctx, root);
  // At midnight "today" moves: re-render so the highlighted column, the now
  // line and past-day restrictions follow it.
  onMidnight(ctx, ctx.refresh);

  const surface = createTimelineSurface(ctx, model, { root, body, viewport, drawers });
  bindTimelineGestures(ctx, model, surface);
  bindTimelineDragging(ctx, model, surface, allDayRow);
  bindEventShortcuts(viewport, ".ww-event", ctx);

  return root;
}

/** The hours in full height: their lines and labels, the columns and the line of the current time. */
function renderViewport(ctx: ViewContext, model: TimelineModel, drawers: HTMLElement[]): HTMLElement {
  const isGroupStart = (idx: number) => idx > 0 && model.columnGroups.some(({ column }) => column === idx);
  return h(
    "div",
    { class: "ww-dayweek__viewport", style: { height: `${model.rows.length * ctx.hourHeight}px` } },
    renderTimelineGrid(ctx, model),
    renderTimelineTimes(ctx, model),
    drawers.map((drawer, idx) =>
      h("div", { class: "ww-dayweek__column", "data-group-start": isGroupStart(idx) }, drawer)
    ),
    renderNowLine(ctx, model, drawers)
  );
}
