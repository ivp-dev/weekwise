import { useContext, useMemo, useRef, useState } from "react";
import type { CSSProperties, HTMLAttributes } from "react";

import { useDragAndDrop } from "@weekwise/dnd/react";
import { cx, isMultiDayRange, toDayMinutes } from "@weekwise/core";

import type { CalendarDate } from "@weekwise/core";

import type { EventData, EventOccurrence, EventPart, EventPreview } from "../../Calendar.types";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarViewportContext } from "../../contexts/CalendarViewportContext";
import ThemeSourceContext from "../../contexts/ThemeSourceContext";
import { useCalendarDateUtils } from "../../date-localization";
import { useDocumentCursor, useIsomorphicLayoutEffect } from "../../hooks";
import Portal from "../../portal";

import PointerPopover from "../pointer-popover";

import styles from "./DragOverlay.module.css";

/** The dragged event is drawn whole, whichever of its parts was picked up. */
const wholeEvent = (
  allDay: boolean,
  occurrence: EventOccurrence<CalendarDate> | undefined,
  preview?: EventPreview<CalendarDate>
): EventPart<CalendarDate> => ({
  isStart: true,
  isEnd: true,
  allDay,
  occurrence,
  preview,
});

/** Props of the overlay; `TTarget` is the data of the view's drop targets (its days). */
export type DragOverlayProps<TTarget = unknown> = HTMLAttributes<HTMLDivElement> & {
  /**
   * Whether to render the pointer time preview popover while dragging.
   * Disabled in views where the overlay transform does not map to minutes.
   */
  showPreview?: boolean;
  /** Height of a minute in pixels, to read the overlay transform as minutes for the preview. */
  pxPerMinute?: number;
  /**
   * The events the view draws itself where they would land, which the overlay leaves out: a timed
   * event across midnight, in every day it reaches (the timeline, see useTimelineDrop), or every
   * event (the month, see useMonthDrop).
   */
  drawsEvents?: "acrossDays" | "all";
  /**
   * Where the view draws the dragged event itself (see `drawsEvents`) now, the part by the pointer
   * at `point` (client coordinates); `null` where it draws none. Released where the event cannot
   * go, the overlay flies back from there onto the event, as it does from its own place.
   */
  getDrawnRect?: (point: { x: number; y: number }) => DOMRect | null;
  /**
   * Where the dragged event would be over the day `target` (its drop target's data), the
   * overlay at `transform`: the event's content shows that time. Read from the drag's own item.
   */
  getPreview?: (
    target: TTarget,
    transform: { top: number; height: number },
    payload: string
  ) => EventPreview<CalendarDate> | undefined;
};

export default function DragOverlay<TTarget = unknown>({
  showPreview = true,
  pxPerMinute = 1,
  drawsEvents,
  getDrawnRect,
  getPreview,
  ...props
}: DragOverlayProps<TTarget>) {
  const { eventMap, eventRenderer, eventClassName, pointerPreviewRenderer, view, eventDragType } = useCalendarContext();
  const { viewportRef } = useCalendarViewportContext();
  const rootRef = useContext(ThemeSourceContext);
  const dateUtils = useCalendarDateUtils();

  const { isDragging, canDrop, dropData, eventPayload, source, x, y, ...transform } = useDragAndDrop(
    ({ draggable, overlay, droppable, canDrop }) => {
      const [target, data] = [...droppable.dropTargets.entries()].shift() ?? [];
      // a day or time of this calendar: a target of the page or of another calendar has no place
      // for the overlay
      const dropData = target && rootRef?.current?.contains(target) ? data : undefined;
      const items = [...draggable.dragTargets.values()].shift();
      // this calendar's own event, not an item of the page or of another calendar
      const eventPayload = items?.find((item) => item[eventDragType] !== undefined)?.[eventDragType] ?? null;

      return {
        ...overlay.transform,
        source: [...draggable.dragTargets.keys()].shift() ?? null,
        canDrop: canDrop(),
        dropData,
        eventPayload,
        // the overlay follows only the calendar's own events: other drags draw their own way
        isDragging: draggable.isDragging && eventPayload !== null,
        x: draggable.x,
        y: draggable.y,
      };
    }
  );

  const dragged = useMemo(() => {
    if (!eventPayload) {
      return null;
    }

    // the drag payload is serialized, so render the original value instead of the parsed one
    const { key } = JSON.parse(eventPayload) as EventData;
    return eventMap.get(key) ?? null;
  }, [eventPayload, eventMap]);
  const eventValue = dragged?.value ?? null;
  // The view draws the event itself: an event across midnight in every day it reaches, or every one.
  const drawnByView = useMemo(() => {
    if (drawsEvents === "all") return true;
    if (drawsEvents !== "acrossDays" || !dragged || dragged.allDay) return false;
    const from = toDayMinutes(dateUtils, dragged.date, dragged.date);
    return isMultiDayRange([from, from + dragged.duration]);
  }, [dateUtils, dragged, drawsEvents]);
  // what the event becomes where it is: the row of all-day events or the timeline say, else it stays
  const dropAllDay = (dropData as { allDay?: boolean } | undefined)?.allDay;
  const allDay = dropAllDay ?? dragged?.allDay ?? false;

  // Released where the event cannot go, outside the calendar or by Escape: the overlay flies back
  // from where it was last over a day onto the event, which reappears under it.
  const lastRef = useRef<{
    transform: typeof transform;
    source: HTMLElement;
    eventValue: unknown;
    allDay: boolean;
    occurrence: EventOccurrence<CalendarDate> | undefined;
  } | null>(null);
  const droppedRef = useRef(false);
  // the drag has been over a day: the overlay has a place to be drawn at
  const [isPlaced, setIsPlaced] = useState(false);
  const [returning, setReturning] = useState<{
    container: HTMLElement;
    style: CSSProperties;
    eventValue: unknown;
    allDay: boolean;
    occurrence: EventOccurrence<CalendarDate> | undefined;
  } | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (isDragging) {
      droppedRef.current = canDrop;
      if (dropData && source && !drawnByView) {
        lastRef.current = { transform, source, eventValue, allDay, occurrence: dragged?.occurrence };
        setIsPlaced(true);
        setReturning(null);
      } else if (dropData && source && getDrawnRect) {
        // the view draws it: back from where the view drew it last. A day the drag leaves takes
        // its drawing away before the drag ends: the last place stays.
        const drawn = getDrawnRect({ x, y });
        const containerRect = viewportRef.current?.getBoundingClientRect();
        if (drawn && containerRect) {
          lastRef.current = {
            transform: {
              ...transform,
              left: drawn.left - containerRect.left,
              top: drawn.top - containerRect.top,
              width: drawn.width,
              height: drawn.height,
            },
            source,
            eventValue,
            allDay,
            occurrence: dragged?.occurrence,
          };
        }
        setReturning(null);
      }
      return;
    }

    setIsPlaced(false);
    const last = lastRef.current;
    lastRef.current = null;
    const container = viewportRef.current;
    if (!last || droppedRef.current || !container || !last.source.isConnected) return;

    const { transform: from } = last;
    const sourceRect = last.source.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    setReturning({
      container,
      eventValue: last.eventValue,
      allDay: last.allDay,
      occurrence: last.occurrence,
      style: {
        left: sourceRect.left - containerRect.left,
        top: sourceRect.top - containerRect.top,
        width: sourceRect.width,
        height: sourceRect.height,
        "--ww-return-left": `${from.left}px`,
        "--ww-return-top": `${from.top}px`,
        "--ww-return-width": `${from.width}px`,
        "--ww-return-height": `${from.height}px`,
      } as CSSProperties,
    });
  });

  // The page shows the drag's cursor: grabbing, or "not allowed" where the event cannot go.
  useDocumentCursor(isDragging ? (canDrop ? "grabbing" : "not-allowed") : null);

  const classOf = (value: unknown) => (value === null ? undefined : eventClassName.current?.(value));

  if (!isDragging) {
    return returning ? (
      <Portal container={returning.container}>
        <div
          {...props}
          className={cx(props.className, classOf(returning.eventValue), styles.root, styles.root_isReturning)}
          style={returning.style}
          onAnimationEnd={() => setReturning(null)}
        >
          {returning.eventValue != null
            ? eventRenderer.current?.(returning.eventValue, view, wholeEvent(returning.allDay, returning.occurrence))
            : null}
        </div>
      </Portal>
    ) : null;
  }

  // over the row of all-day events, the row shows where the event goes; over a target of the page
  // or of another calendar that takes it, that target shows it
  if (!isPlaced || drawnByView || dropAllDay === true || (canDrop && !dropData)) {
    return null;
  }

  // Over a day or time the event cannot be dropped on, or outside the calendar, the overlay
  // stays where it was last placed, marked as blocked.
  const isBlocked = !canDrop;

  return (
    // a drag runs after mount: the viewport is there
    // oxlint-disable-next-line react/refs
    <Portal container={viewportRef.current}>
      <div
        {...props}
        className={cx(props.className, classOf(eventValue), styles.root, {
          [styles.root_isDragging]: isDragging,
          [styles.root_isBlocked]: isBlocked,
        })}
        style={{ ...transform }}
      >
        {eventValue != null
          ? eventRenderer.current?.(
              eventValue,
              view,
              wholeEvent(
                allDay,
                dragged?.occurrence,
                // where it was last placed: the time it would have, blocked or not
                dropData && eventPayload ? getPreview?.(dropData as TTarget, transform, eventPayload) : undefined
              )
            )
          : null}
      </div>
      {showPreview && !isBlocked && (
        <PointerPopover coordinates={{ x, y }}>
          {dropData
            ? pointerPreviewRenderer.current?.(
                dropData.date,
                Math.round(transform.top / pxPerMinute),
                Math.round(transform.height / pxPerMinute)
              )
            : null}
        </PointerPopover>
      )}
    </Portal>
  );
}
