import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import {
  formatEventRange,
  getEventKeyChange,
  getViewRange,
  isEventInRange,
  isSameEventRange,
  type CalendarDate,
  type CalendarView,
  type DateAdapter,
  type EventChangeInfo,
  type EventData,
  type EventKey,
  type EventLimits,
  type EventMap,
  type WeekDay,
} from "@weekwise/core";

import useEventCallback from "./useEventCallback";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

interface UseKeyboardEditingParams {
  rootRef: RefObject<HTMLElement | null>;
  dateUtils: DateAdapter<CalendarDate>;
  eventMap: EventMap<unknown, CalendarDate>;
  limits: EventLimits<CalendarDate>;
  timeStep: number;
  view: CalendarView;
  viewValue: CalendarDate;
  startWeek: WeekDay;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
  changeViewValue: (date: CalendarDate, view: CalendarView) => void;
  /** Shows the focus ring of an event. */
  showFocus: (key: EventKey) => void;
  /** A time range as the pointer preview writes it. */
  formatTime: (start: CalendarDate, end: CalendarDate) => ReactNode;
}

/** The focusable elements of an event: its card on each day it reaches, or its bar in each week. */
function findCards(root: HTMLElement, key: EventKey): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("[data-key]")]
    .filter((element) => element.dataset.key === String(key))
    .map((element) => (element.matches('[role="button"]') ? element : element.querySelector('[role="button"]')))
    .filter((element): element is HTMLElement => element !== null);
}

/**
 * Moves and resizes the focused event by the keyboard (see `getEventKeyChange` in core). The change
 * is the page's to apply; once `items` have it, the calendar shows the event's new dates, keeps the
 * focus on it and gives its new time to announce.
 */
export default function useKeyboardEditing(params: UseKeyboardEditingParams) {
  const { rootRef, dateUtils, eventMap, limits, timeStep, view, viewValue, startWeek } = params;
  const { onEventChange, changeViewValue, formatTime, showFocus } = params;

  const [announcement, setAnnouncement] = useState<ReactNode>("");
  // the event as it was when the key was pressed, until `items` have the change
  const pendingRef = useRef<EventData<unknown, CalendarDate> | null>(null);
  const refocusRef = useRef<EventKey | null>(null);

  const handleEventMap = useEventCallback((events: EventMap<unknown, CalendarDate>) => {
    const before = pendingRef.current;
    if (!before) return;
    const event = events.get(before.key);
    if (!event || isSameEventRange(dateUtils, before, event)) return;
    pendingRef.current = null;
    refocusRef.current = event.key;
    setAnnouncement(formatEventRange(dateUtils, event, formatTime));
    if (!isEventInRange(dateUtils, event, getViewRange(dateUtils, view, viewValue, startWeek))) {
      changeViewValue(event.date, view);
    }
  });
  useEffect(() => handleEventMap(eventMap), [eventMap, handleEventMap]);

  // On every render: the event may be drawn only once the calendar shows the period it moved to.
  useIsomorphicLayoutEffect(() => {
    focusMovedEvent();
  });
  useEffect(() => {
    focusMovedEvent();
  });

  function focusMovedEvent() {
    const root = rootRef.current;
    const key = refocusRef.current;
    if (!root || key === null) return;
    const cards = findCards(root, key);
    const active = root.ownerDocument.activeElement;
    let card = cards.find((element) => element === active);
    if (!card) {
      if (active && active !== root.ownerDocument.body) {
        // the user went on to something else meanwhile
        refocusRef.current = null;
        return;
      }
      card = cards[0];
    }
    if (!card) return;
    refocusRef.current = null;
    if (card !== active) card.focus({ preventScroll: true });
    showFocus(key);
    // jsdom has none
    card.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  const handleEventKey = useEventCallback((key: EventKey, e: KeyboardEvent): boolean => {
    const event = eventMap.get(key);
    const change = event && getEventKeyChange(dateUtils, event, e, { ...limits, view, timeStep });
    if (change === undefined) return false;
    // also where the event cannot go: Alt and the left arrow is the browser's "Back"
    e.preventDefault();
    showFocus(key);
    if (event && change) {
      pendingRef.current = event;
      onEventChange(key, change.date, change.info);
    }
    return true;
  });

  return { announcement, handleEventKey };
}
