import { h } from "../../dom";
import type { ViewContext } from "../context";
import type { TimelineModel } from "./model";

/** The lines of the timeline's hours and steps; steps out of the time frame are hatched. */
export function renderTimelineGrid({ hourHeight }: ViewContext, { rows }: TimelineModel) {
  return h(
    "div",
    { class: "ww-dayweek__grid", "aria-hidden": "true" },
    rows.map((row, rowIdx) =>
      h(
        "div",
        { class: "ww-dayweek__row", style: { height: `${hourHeight}px` } },
        row.steps.map(([, , outOfBounds], stepIdx) =>
          outOfBounds
            ? h("div", {
                class: "ww-dayweek__step ww-dayweek__step--out",
                // the hatching runs on from the top of the timeline
                style: { "--ww-y": `${rowIdx * hourHeight + (stepIdx * hourHeight) / row.steps.length}px` },
              })
            : h("div", { class: "ww-dayweek__step" })
        )
      )
    )
  );
}

/** The labels of the hours. */
export function renderTimelineTimes({ hourHeight }: ViewContext, { rows }: TimelineModel) {
  return h(
    "div",
    { class: "ww-dayweek__times" },
    rows.map((row) => h("time", { class: "ww-dayweek__time", style: { height: `${hourHeight}px` } }, row.time))
  );
}
