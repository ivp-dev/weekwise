import type { CalendarDate } from "@weekwise/core";
import { useMemo } from "react";
import type { RefObject } from "react";

import {
  getEventTimeFrameFromInfo,
  resizeEventDays,
  type DateAdapter,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
} from "@weekwise/core";

import { useEventCallback, useGlobalListeners, useItemsLayout, useStateRef } from "../../hooks";

export type MonthResizeEdge = "start" | "end";

interface ResizeSession {
  key: EventKey;
  edge: MonthResizeEdge;
  /** The change so far; `null` until the edge reaches another day. */
  result: ReturnType<typeof resizeEventDays<CalendarDate>>;
}

/** Driven by the `useMove` listeners of a bar's edge. */
export interface MonthResizeActions {
  start: (key: EventKey, edge: MonthResizeEdge) => void;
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
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
}

/**
 * Stretches an event into other days by the left or right edge of its month-view bar.
 * `eventMap` is the map to draw while it changes, with the event's new range.
 */
export default function useMonthResize<TValue>(params: UseMonthResizeParams<TValue>) {
  const { days, viewportRef, cellsRef, dateUtils, eventMap, disabled, getIsDayDisabled, onEventChange } = params;

  const [session, setSession, sessionRef] = useStateRef<ResizeSession | null>(null);
  // Escape drops the change
  const { addGlobalListener, removeAllGlobalListeners } = useGlobalListeners();
  // the grid and its day cells, measured once a resize starts
  const layout = useItemsLayout(viewportRef, cellsRef);

  const end = useEventCallback((commit: boolean = true) => {
    const current = sessionRef.current;
    if (!current) return;
    removeAllGlobalListeners();
    layout.release();
    setSession(null);
    if (commit && current.result) {
      onEventChange(current.key, current.result.date, current.result.info);
    }
  });

  const handleKeyDown = useEventCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") end(false);
  });

  const start = useEventCallback((key: EventKey, edge: MonthResizeEdge) => {
    if (disabled || sessionRef.current) return;
    layout.measure();
    setSession({ key, edge, result: null });
    addGlobalListener(document, "keydown", handleKeyDown, true);
  });

  const move = useEventCallback((x: number, y: number) => {
    const current = sessionRef.current;
    const event = current && eventMap.get(current.key);
    const target = days[layout.nearestIndex(x, y)];
    // an edge does not go into a day that cannot be edited; the last valid range stays
    if (!current || !event || !target || getIsDayDisabled?.(target)) return;
    setSession({ ...current, result: resizeEventDays(dateUtils, event, current.edge, target) });
  });

  const actions = useMemo<MonthResizeActions>(() => ({ start, move, end }), [end, move, start]);

  const shownEventMap = useMemo(() => {
    const event = session?.result && eventMap.get(session.key);
    if (!session?.result || !event) return eventMap;
    const [date] = getEventTimeFrameFromInfo(dateUtils, session.result.date, session.result.info);
    return new Map(eventMap).set(session.key, { ...event, date, duration: session.result.info.duration });
  }, [dateUtils, eventMap, session]);

  return {
    /** Key of the event being resized, if any. */
    resizingKey: session?.key,
    actions,
    eventMap: shownEventMap,
  };
}
