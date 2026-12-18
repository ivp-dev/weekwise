import type { CalendarDate } from "@weekwise/core";
import { useCallback, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

import {
  fromDayMinutes,
  getTimeFrame,
  isPastDay,
  resizeEventRange,
  toDayMinutes,
  type DateAdapter,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
  type TimeBounds,
} from "@weekwise/core";

import useCurrentRef from "./useCurrentRef";
import useDocumentCursor from "./useDocumentCursor";
import useEventCallback from "./useEventCallback";
import useGlobalListeners from "./useGlobalListeners";
import useItemsLayout from "./useItemsLayout";

const DAY = 24 * 60;

export type ResizeEdge = "top" | "bottom";

/** An event being resized: its range in wall-clock minutes from the first visible day. */
export interface ResizeState {
  key: EventKey;
  range: [number, number];
  /** Pointer position, for the time preview. */
  x: number;
  y: number;
  /** The pointer is where the edge cannot go; the last valid range stays. */
  blocked: boolean;
}

interface ResizeSession {
  key: EventKey;
  edge: ResizeEdge;
  original: [number, number];
  range: [number, number];
  x: number;
  y: number;
}

export interface EventResizeActions {
  start: (key: EventKey, edge: ResizeEdge, x: number, y: number) => void;
  move: (x: number, y: number) => void;
  /** Applies the change; `false` drops it. */
  end: (commit?: boolean) => void;
}

interface UseEventResizeParams {
  days: CalendarDate[];
  viewportRef: RefObject<HTMLElement | null>;
  /** The day columns by day index, where the pointer picks the day. */
  columnsRef: { readonly current: readonly (HTMLElement | null)[] };
  dateUtils: DateAdapter<CalendarDate>;
  bounds: TimeBounds;
  timeStep: number;
  preventOutBoundsChanges: boolean;
  disabled: boolean;
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  eventMap: EventMap<unknown, CalendarDate>;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
}

/**
 * Resizes an event by its top or bottom edge, into other days too (like macOS Calendar):
 * dragging the bottom edge into a later day ends the event there, the first day filling
 * to midnight. The view draws the event from {@link ResizeState} while it changes.
 */
export default function useEventResize(params: UseEventResizeParams) {
  const { days, viewportRef, columnsRef, dateUtils, bounds, timeStep, preventOutBoundsChanges } = params;
  const [state, setState] = useState<ResizeState | null>(null);
  const session = useRef<ResizeSession | null>(null);
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();
  // the timeline and its day columns, measured once a resize starts
  const layout = useItemsLayout(viewportRef, columnsRef);

  const paramsRef = useCurrentRef(params);

  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const timelineMinutes = bounds.hideMinMaxTime ? (bounds.hourMax - bounds.hourMin) * 60 : DAY;

  const update = useCallback(
    (x: number, y: number) => {
      const current = session.current;
      const viewport = layout.container();
      if (!current || !viewport) return;
      current.x = x;
      current.y = y;

      const { disabled, getIsDayDisabled } = paramsRef.current;
      const snap = (minute: number) => Math.round(minute / timeStep) * timeStep;
      const minute = snap(
        Math.min(Math.max(((y - viewport.top) / viewport.height) * timelineMinutes, 0), timelineMinutes)
      );

      // The column under the pointer, or the nearest one.
      const dayIndex = Math.max(layout.nearestIndex(x, y, "x"), 0);

      const next = resizeEventRange(
        { start: current.original[0], end: current.original[1] },
        current.edge,
        dayIndex,
        minute,
        {
          dayCount: days.length,
          bounds,
          timeStep,
          // An event across midnight passes hours a time frame leaves out.
          crossDays: !preventOutBoundsChanges || (bounds.hourMin <= 0 && bounds.hourMax >= 24),
          getFrame: (idx) => {
            if (!preventOutBoundsChanges) return [0, timelineMinutes];
            const [top, bottom] = getTimeFrame(dateUtils, days[idx], bounds);
            return [
              Math.ceil(top / timeStep) * timeStep,
              Math.min(Math.ceil(bottom / timeStep) * timeStep, timelineMinutes),
            ];
          },
          canEditDay: (idx) =>
            !disabled &&
            !getIsDayDisabled?.(days[idx]) &&
            !(preventOutBoundsChanges && isPastDay(dateUtils, days[idx])),
        }
      );
      if (next) current.range = next;
      setState({ key: current.key, range: current.range, x, y, blocked: !next });
    },
    [bounds, dateUtils, days, layout, paramsRef, preventOutBoundsChanges, timeStep, timelineMinutes]
  );

  // Auto-scroll moves the timeline under a still pointer: the layout follows, the time under the
  // pointer changes. Stable, so `end` removes the listener `start` added.
  const handleScroll = useEventCallback(() => {
    const current = session.current;
    if (current) update(current.x, current.y);
  });

  const actions = useMemo<EventResizeActions>(
    () => ({
      start(key, edge, x, y) {
        const event = paramsRef.current.eventMap.get(key);
        if (!event || !days[0] || !layout.measure()) return;
        const start = toDayMinutes(dateUtils, days[0], event.date);
        const original: [number, number] = [start, start + event.duration];
        session.current = { key, edge, original, range: original, x, y };
        addGlobalListener(document, "scroll", handleScroll, true);
        setState({ key, range: original, x, y, blocked: false });
      },
      move: update,
      end(commit = true) {
        const current = session.current;
        // Auto-scroll may have moved the timeline since the last scroll event (Safari sends them with
        // the next frame): the range is taken from where the timeline is now.
        if (current) update(current.x, current.y);
        session.current = null;
        removeGlobalListener(document, "scroll", handleScroll, true);
        layout.release();
        setState(null);
        if (!current || !commit) return;
        const [start, end] = current.range;
        if (start === current.original[0] && end === current.original[1]) return;
        const dayIndex = Math.floor(start / DAY);
        paramsRef.current.onEventChange(current.key, fromDayMinutes(dateUtils, days[0], dayIndex * DAY), {
          from: start - dayIndex * DAY,
          duration: end - start,
        });
      },
    }),
    [addGlobalListener, dateUtils, days, handleScroll, layout, paramsRef, removeGlobalListener, update]
  );

  // Over a place the edge cannot go: "not allowed" cursor on the whole page.
  useDocumentCursor(state?.blocked ? "not-allowed" : null);

  /** Start of the range: its day and the timeline position in it, for the time preview. */
  const previewOf = (range: [number, number]) => {
    const dayIndex = Math.floor(range[0] / DAY);
    return {
      date: fromDayMinutes(dateUtils, days[0], dayIndex * DAY),
      top: range[0] - dayIndex * DAY - offset,
      duration: range[1] - range[0],
    };
  };

  return { state, actions, previewOf };
}
