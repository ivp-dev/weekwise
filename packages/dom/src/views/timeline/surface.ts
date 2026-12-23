import { splitIntoColumns, type ResourceKey } from "@weekwise/core";

import { createPointerPreview, nearestIndex } from "../../dom";
import { clamp, type ViewContext } from "../context";
import { createEdgeScroller } from "../pointer";
import type { MinuteRange, TimelineModel } from "./model";

/** The elements of a drawn timeline that gestures and drags work on. */
export interface TimelineElements {
  root: HTMLElement;
  /** What scrolls. */
  body: HTMLElement;
  /** The hours in full height, inside the body. */
  viewport: HTMLElement;
  /** The place for the events of each column. */
  drawers: HTMLElement[];
}

/** The drawn timeline as gestures and drags read it: what is at a point, and where a range is drawn. */
export function createTimelineSurface(ctx: ViewContext, model: TimelineModel, elements: TimelineElements) {
  const { body, viewport, drawers } = elements;
  const preview = createPointerPreview(elements.root);
  ctx.onCleanup(preview.hide);

  return {
    ...elements,
    /** The label at the pointer: the time a change would give. */
    preview,

    /** Shows the time of a range at the pointer. */
    showTimeOf(x: number, y: number, range: MinuteRange) {
      const { date, info } = model.changeOf(range);
      preview.show(x, y, ctx.previewText(date, info.from - model.offset, info.duration));
    },

    /** Minutes on the timeline at `y`. */
    minuteAt: (y: number) =>
      clamp((y - viewport.getBoundingClientRect().top) / model.pxPerMinute, 0, model.totalMinutes),

    /** The column at `x`, or the nearest one. */
    columnAt: (x: number) => model.columns[nearestIndex(drawers, x)],

    /** The parts a range is drawn in: a column of each of `resources` on each day it covers. */
    placesOf: (range: MinuteRange, resources: readonly ResourceKey[] | undefined) =>
      splitIntoColumns(range, model.days.length, ctx.bounds, model.columns, resources),

    /** Scrolls the timeline while the pointer is held near its edges; null where it does not scroll. */
    createScroller: (onScroll?: () => void) =>
      // columns of resources scroll sideways, whether the timeline scrolls or not
      ctx.scrollable || ctx.resourceOrder ? createEdgeScroller(ctx, body, onScroll) : null,
  };
}

export type TimelineSurface = ReturnType<typeof createTimelineSurface>;
