import type { CalendarDate } from "@weekwise/core";
import { useCallback, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

import {
  resizeEventRange,
  toDayMinutes,
  type DateAdapter,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
  type TimeBounds,
  type TimelineColumn,
} from "@weekwise/core";

import useCurrentRef from "./useCurrentRef";
import useDocumentCursor from "./useDocumentCursor";
import useEventCallback from "./useEventCallback";
import useGlobalListeners from "./useGlobalListeners";
import useItemsLayout from "./useItemsLayout";
import useTimelinePlacement from "./useTimelinePlacement";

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
  /** The columns of the timeline: a day each, or a resource's day. */
  columns: readonly TimelineColumn<CalendarDate>[];
  /** Their elements, where the pointer picks the day. */
  columnsRef: { readonly current: readonly (HTMLElement | null)[] };
  dateUtils: DateAdapter<CalendarDate>;
  bounds: TimeBounds;
  timeStep: number;
  preventOutBoundsChanges: boolean;
  disabled: boolean;
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  /** Whether a resize may take an event across midnight (`allowAcrossMidnight`); defaults to true. */
  allowAcrossMidnight?: boolean;
  eventMap: EventMap<unknown, CalendarDate>;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
}

/**
 * Resizes an event by its top or bottom edge, into other days too (like macOS Calendar):
 * dragging the bottom edge into a later day ends the event there, the first day filling
 * to midnight. The view draws the event from {@link ResizeState} while it changes.
 */
export default function useEventResize(params: UseEventResizeParams) {
  const { days, viewportRef, columnsRef, dateUtils, timeStep } = params;
  const [state, setState] = useState<ResizeState | null>(null);
  const session = useRef<ResizeSession | null>(null);
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();
  // the timeline and its day columns, measured once a resize starts
  const layout = useItemsLayout(viewportRef, columnsRef);

  const paramsRef = useCurrentRef(params);

  const { getOptions, previewOf, changeOf, timelineMinutes } = useTimelinePlacement(params);

  const update = useCallback(
    (x: number, y: number) => {
      const current = session.current;
      const viewport = layout.container();
      if (!current || !viewport) return;
      current.x = x;
      current.y = y;

      const snap = (minute: number) => Math.round(minute / timeStep) * timeStep;
      const minute = snap(
        Math.min(Math.max(((y - viewport.top) / viewport.height) * timelineMinutes, 0), timelineMinutes)
      );

      // The column under the pointer, or the nearest one.
      const dayIndex = paramsRef.current.columns[layout.nearestIndex(x, y, "x")]?.dayIndex ?? 0;

      const next = resizeEventRange(
        { start: current.original[0], end: current.original[1] },
        current.edge,
        dayIndex,
        minute,
        getOptions()
      );
      if (next) current.range = next;
      setState({ key: current.key, range: current.range, x, y, blocked: !next });
    },
    [getOptions, layout, paramsRef, timeStep, timelineMinutes]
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
        const { date, info } = changeOf(current.range);
        paramsRef.current.onEventChange(current.key, date, info);
      },
    }),
    [addGlobalListener, changeOf, dateUtils, days, handleScroll, layout, paramsRef, removeGlobalListener, update]
  );

  // on the whole page: the pointer leaves the edge, which goes by steps; "not allowed" where it cannot go
  useDocumentCursor(state && (state.blocked ? "not-allowed" : "ns-resize"));

  return { state, actions, previewOf };
}
