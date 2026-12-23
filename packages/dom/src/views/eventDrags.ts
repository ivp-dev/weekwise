import { getEventDragData, readEventDragData, WEEKWISE_EVENT_TYPE, type CalendarDate } from "@weekwise/core";
import type { Coordinates, DragAndDropState } from "@weekwise/dnd";

import { setDragCursor } from "../dom";
import type { EventPart, ExternalDrag } from "../types";
import { parseKey, parseKeyString, partsOf, resourceOf, type EventData, type ViewContext } from "./context";

/** An event as its drag starts. */
export interface GrabbedEvent extends Coordinates {
  event: EventData;
  /** The element it was grabbed by. */
  source: HTMLElement;
  /** Its elements in the view: an event may be drawn in several parts. */
  parts: HTMLElement[];
}

export interface EventDragsOptions {
  /** The elements of events in the view. */
  selector: string;
  /** Minutes from the start of an event to the point of its `source` at `y`, on a timeline. */
  getGrab?: (event: EventData, source: HTMLElement, y: number) => number;
  onStart: (grabbed: GrabbedEvent) => void;
  /** The drag ended, dropped or cancelled: after a drop the calendar is drawn anew. */
  onEnd: (isDropped: boolean) => void;
}

/**
 * Makes the events in `root` drag sources of the calendar's store. A drag carries the event's key,
 * under the calendar's own type, and the event as `WEEKWISE_EVENT_TYPE` for the drop targets of the page.
 */
export function bindEventDrags(ctx: ViewContext, root: HTMLElement, options: EventDragsOptions) {
  const { selector, getGrab, onStart, onEnd } = options;
  if (ctx.disabled) return;
  const eventOf = (source: HTMLElement) => ctx.eventMap.get(parseKey(source, ctx));

  ctx.onCleanup(
    ctx.dnd.getState().registerDragSource(root, {
      selector,
      getItems: (source, { y }) => {
        const event = eventOf(source);
        const data = event && getEventDragData(ctx.dateUtils, event, getGrab?.(event, source, y));
        return [{ [ctx.eventDragType]: source.dataset.key ?? "", ...(data && { [WEEKWISE_EVENT_TYPE]: data }) }];
      },
      getAllowedDropOperations: () => ["move"],
      onDragStart: ({ source, x, y }) => {
        const event = eventOf(source);
        if (!event) return;
        ctx.grabbedResource = resourceOf(source, ctx);
        onStart({ event, source, parts: partsOf(root, selector, source.dataset.key), x, y });
        setDragCursor("grabbing");
      },
      // grabbing where it can drop, not allowed elsewhere
      onDragMove: () => {
        const { dropOperation } = ctx.dnd.getState().droppable;
        setDragCursor(dropOperation === "cancel" ? "not-allowed" : "grabbing");
      },
      onDragEnd: ({ dropOperation }) => {
        const isDropped = dropOperation !== "cancel";
        setDragCursor(null);
        onEnd(isDropped);
        if (isDropped) ctx.refresh();
      },
    })
  );
}

/** The event of this calendar its store's drag carries, if any. */
export function draggedEvent(ctx: ViewContext, state: DragAndDropState = ctx.dnd.getState()) {
  for (const items of state.draggable.dragTargets.values()) {
    const raw = items[0]?.[ctx.eventDragType];
    if (raw !== undefined) return ctx.eventMap.get(parseKeyString(raw, ctx));
  }
  return undefined;
}

/**
 * The event of another calendar on the store that its drag carries, if any: a drop of it keeps its
 * length, and its time of day on a day of the month.
 */
export function draggedFromElsewhere(ctx: ViewContext) {
  const [items] = ctx.dnd.getState().draggable.dragTargets.values();
  return readEventDragData(items);
}

/**
 * The cards of a drag from elsewhere, drawn by `renderExternalDrop`; null where it draws nothing.
 * It is asked for the `whole` of the event as the drag comes over the view, and that content is the
 * first card drawn.
 */
export function createExternalCards(
  ctx: ViewContext,
  drag: ExternalDrag,
  whole: Pick<EventPart<CalendarDate>, "allDay" | "preview">
) {
  let first = ctx.renderExternalDrop(drag, { isStart: true, isEnd: true, ...whole });
  if (!first) return null;
  return (part: EventPart<CalendarDate>) => {
    const card = part.isStart && part.isEnd ? first : null;
    first = null;
    return card ?? ctx.renderExternalDrop(drag, part);
  };
}
