import { cx, EVENT_SLOT_ATTRIBUTE, getTimelineSlot, isPastDay } from "@weekwise/core";

import { h } from "../../dom";
import { resourceAttributes, type ViewContext } from "../context";
import { resourceTitleOf } from "./head";
import type { MeasuredEventData, TimelineModel } from "./model";

/** An event's part on the timeline: the store's drag source, one per day the event is shown in. */
export const EVENT_SELECTOR = ".ww-event[data-key]";

/** `base` plus the classes of a part of an event that continues from / into another day. */
export const eventClasses = (base: string, part: { isStart: boolean; isEnd: boolean }) =>
  cx(base, !part.isStart && "ww-event--continued-before", !part.isEnd && "ww-event--continued-after");

/** The place for the events of each column, with its events. */
export function renderTimelineDrawers(ctx: ViewContext, model: TimelineModel): HTMLElement[] {
  const { dateUtils } = ctx;
  return model.columns.map(({ date, dayIndex, resource }, column) =>
    h(
      "div",
      {
        class: "ww-dayweek__drawer",
        "data-index": column,
        "data-today": dayIndex === model.todayIndex,
        // the headings do not tell a screen reader whose column an event is in
        ...(resource !== undefined && {
          role: "group",
          "aria-label": `${resourceTitleOf(ctx, resource)}, ${dateUtils.format(date, "dateLong")}`,
        }),
        "data-past": ctx.preventOutBoundsChanges && isPastDay(dateUtils, date),
        "data-disabled": ctx.isDayDisabled(date),
      },
      h(
        "div",
        { class: "ww-dayweek__events" },
        model.events[column].map((event) => renderEvent(ctx, model, event, column))
      )
    )
  );
}

function renderEvent(ctx: ViewContext, model: TimelineModel, event: MeasuredEventData, column: number) {
  const { isStart, isEnd, rect } = event;
  const resizable = model.canResize(event);
  return h(
    "div",
    {
      class: eventClasses(ctx.disabled ? "ww-event ww-event--disabled" : "ww-event", event),
      role: "button",
      tabindex: 0,
      "data-key": String(event.key),
      ...resourceAttributes(model.columns[column].resource),
      [EVENT_SLOT_ATTRIBUTE]: getTimelineSlot(column, event.start),
      style: { top: `${rect.y}%`, left: `${rect.x}%`, width: `${rect.width}%`, height: `${rect.height}%` },
    },
    // Edges only where the event starts and ends, not at midnight between its days.
    resizable && isStart && h("div", { class: "ww-event__resize ww-event__resize--top", "data-edge": "top" }),
    h("div", { class: "ww-event__content" }, ctx.renderEventContent(event, { isStart, isEnd, allDay: false })),
    resizable && isEnd && h("div", { class: "ww-event__resize ww-event__resize--bottom", "data-edge": "bottom" })
  );
}
