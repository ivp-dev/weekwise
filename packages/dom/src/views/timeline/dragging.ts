import { pickDropOperation } from "@weekwise/dnd";

import { DAY_MINUTES, type EventData, type ViewContext } from "../context";
import { bindEventDrags, draggedEvent } from "../eventDrags";
import { EVENT_SELECTOR } from "./drawers";
import { createTimelineDrop, type MovingEvent } from "./drop";
import type { TimelineModel } from "./model";
import type { TimelineSurface } from "./surface";

/**
 * Drags over the timeline: an event is a drag source of the calendar's store, the timeline one of
 * its drop targets. An event of the timeline dropped on the row of all-day events (`allDayRow`)
 * becomes all-day there; an all-day event dropped here becomes an hour.
 */
export function bindTimelineDragging(
  ctx: ViewContext,
  model: TimelineModel,
  surface: TimelineSurface,
  allDayRow: HTMLElement | undefined
) {
  if (ctx.disabled) return;
  const { body, viewport, drawers } = surface;
  const drop = createTimelineDrop(ctx, model, surface);
  const scroller = surface.createScroller();

  /** The event of the timeline being dragged, and its elements. */
  let moving: (MovingEvent & { parts: HTMLElement[] }) | null = null;

  /** Minutes from the start of `event` to the point of its `part` element grabbed at `y`. */
  const grabOffsetOf = (event: EventData, part: HTMLElement, y: number) => {
    const dayIndex = model.columns.find((_, idx) => drawers[idx].contains(part))?.dayIndex ?? 0;
    return dayIndex * DAY_MINUTES + model.offset + surface.minuteAt(y) - model.rangeOf(event)[0];
  };

  bindEventDrags(ctx, viewport, {
    selector: EVENT_SELECTOR,
    getGrab: grabOffsetOf,
    onStart: ({ event, source, parts, y }) => {
      moving = { event, original: model.rangeOf(event), grabOffset: grabOffsetOf(event, source, y), parts };
      parts.forEach((part) => part.classList.add("ww-event--dragging"));
    },
    onEnd: () => {
      moving?.parts.forEach((part) => part.classList.remove("ww-event--dragging"));
      moving = null;
      surface.preview.hide();
      scroller?.stop();
    },
  });

  ctx.onCleanup(
    ctx.dnd.getState().registerDropTarget(body, {
      data: { timeline: true },
      // resolved, and drawn, at every point the pointer is over
      getDropOperationForPoint: (types, allowed, point) => {
        if (ctx.acceptsExternalDrop(types)) {
          return drop.showExternal(types, point) ? pickDropOperation(allowed, "copy") : "cancel";
        }
        const event = types.has(ctx.eventDragType) ? draggedEvent(ctx) : undefined;
        if (!event) return "cancel";
        const valid = moving?.event.key === event.key ? drop.showMove(moving, point) : drop.showHour(event, point);
        return valid ? "move" : "cancel";
      },
      onDropExit: drop.hide,
      onDrop: ({ items }) => drop.apply(items),
    })
  );

  if (!scroller) return;
  // the timeline scrolls under one of its events held near its edges, but not under the row of
  // all-day events; under another drag of the store (the page's) only while it is over the timeline
  ctx.onCleanup(
    ctx.dnd.subscribe((state) => {
      const { isDragging, x, y } = state.draggable;
      const { dropTargets } = state.droppable;
      const own = draggedEvent(ctx, state) !== undefined;
      const scrolls = own ? !(allDayRow && dropTargets.has(allDayRow)) : dropTargets.has(body);
      if (isDragging && scrolls) scroller.update(x, y);
      else scroller.stop();
    })
  );
}
