import type { CalendarDate } from "@weekwise/core";
import { useMemo, useState } from "react";
import type { RefObject } from "react";

import {
  getEventTimeFrameFromInfo,
  resizeEventDays,
  type DateAdapter,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
  type PinnedLanes,
} from "@weekwise/core";

import { useDocumentCursor, useEventCallback, useItemsLayout, useStateRef } from "../../hooks";
import type { MonthPlacement } from "./useMonthPlacement";

export type MonthResizeEdge = "start" | "end";

interface ResizeSession {
  key: EventKey;
  edge: MonthResizeEdge;
  /** The change so far; `null` until the edge reaches another day. */
  result: ReturnType<typeof resizeEventDays<CalendarDate>>;
}

/** Driven by the `useMove` listeners of a bar's edge. */
export interface MonthResizeActions {
  /** `lane`: of the bar grabbed; `weeks`: of the event's bar in each week, as they are drawn. */
  start: (key: EventKey, edge: MonthResizeEdge, lane: number, weeks?: PinnedLanes["weeks"]) => void;
  move: (x: number, y: number) => void;
  /** Applies the change; `false` drops it. */
  end: (commit?: boolean) => void;
}

interface UseMonthResizeParams<TValue> {
  /** Days of the month grid. */
  days: CalendarDate[];
  viewportRef: RefObject<HTMLElement | null>;
  /** The day cells, in the order of `days`: the edge goes into the one nearest the pointer. */
  cellsRef: { readonly current: readonly (HTMLElement | null)[] };
  dateUtils: DateAdapter<CalendarDate>;
  eventMap: EventMap<TValue, CalendarDate>;
  disabled: boolean;
  /** Where the event may go (see `useMonthPlacement`). */
  placement: MonthPlacement;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
}

/**
 * Stretches an event into other days by the left or right edge of its month-view bar.
 * `eventMap` is the map to draw while it changes, with the event's new range.
 */
export default function useMonthResize<TValue>(params: UseMonthResizeParams<TValue>) {
  const { days, viewportRef, cellsRef, dateUtils, eventMap, disabled, placement, onEventChange } = params;

  const [session, setSession, sessionRef] = useStateRef<ResizeSession | null>(null);
  // the lanes of the event last stretched: it stays in them, also once it is changed
  const [pinned, setPinned] = useState<PinnedLanes | null>(null);
  // the grid and its day cells, measured once a resize starts
  const layout = useItemsLayout(viewportRef, cellsRef);

  const end = useEventCallback((commit: boolean = true) => {
    const current = sessionRef.current;
    if (!current) return;
    layout.release();
    setSession(null);
    if (commit && current.result) {
      onEventChange(current.key, current.result.date, current.result.info);
    }
  });

  const start = useEventCallback(
    (key: EventKey, edge: MonthResizeEdge, lane: number, weeks: PinnedLanes["weeks"] = []) => {
      if (disabled || sessionRef.current) return;
      layout.measure();
      setPinned({ key, lane, weeks });
      setSession({ key, edge, result: null });
    }
  );

  const move = useEventCallback((x: number, y: number) => {
    const current = sessionRef.current;
    const event = current && eventMap.get(current.key);
    const target = days[layout.nearestIndex(x, y)];
    // an edge does not go where the event cannot be; the last valid range stays
    if (!current || !event || !target || !placement.canStartOn(target)) return;
    const result = resizeEventDays(dateUtils, event, current.edge, target);
    if (result && !placement.fits(result.date, result.info, event)) return;
    setSession({ ...current, result });
  });

  const actions = useMemo<MonthResizeActions>(() => ({ start, move, end }), [end, move, start]);

  const shownEventMap = useMemo(() => {
    const event = session?.result && eventMap.get(session.key);
    if (!session?.result || !event) return eventMap;
    const [date] = getEventTimeFrameFromInfo(dateUtils, session.result.date, session.result.info);
    return new Map(eventMap).set(session.key, { ...event, date, duration: session.result.info.duration });
  }, [dateUtils, eventMap, session]);

  // on the whole page: the pointer leaves the edge, which goes by days
  useDocumentCursor(session ? "ew-resize" : null);

  return {
    /** Key of the event being resized, if any. */
    resizingKey: session?.key,
    pinned,
    actions,
    eventMap: shownEventMap,
  };
}
