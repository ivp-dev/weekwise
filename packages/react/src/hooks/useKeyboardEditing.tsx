import { Fragment, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import {
  followChange,
  formatEventRange,
  formatEventResources,
  getEventColumnResources,
  getEventKeyChange,
  getResourceAttribute,
  getViewRange,
  isEventInRange,
  isFocusElsewhere,
  resolveEventChange,
  shallowEqual,
  type CalendarDate,
  type CalendarResource,
  type CalendarView,
  type ColumnResource,
  type DateAdapter,
  type EventChangeInfo,
  type EventKey,
  type EventLimits,
  type EventMap,
  type PendingChange,
  type TimelineColumn,
  type ShownDays,
  type WeekDay,
} from "@weekwise/core";

import { useMessages } from "../date-localization";

import useEventCallback from "./useEventCallback";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";

interface UseKeyboardEditingParams {
  rootRef: RefObject<HTMLElement | null>;
  dateUtils: DateAdapter<CalendarDate>;
  eventMap: EventMap<unknown, CalendarDate>;
  /** The events in other dates than those shown. */
  buildEvents: (range: { start: CalendarDate; end: CalendarDate }) => EventMap<unknown, CalendarDate>;
  limits: EventLimits<CalendarDate>;
  timeStep: number;
  view: CalendarView;
  viewValue: CalendarDate;
  startWeek: WeekDay;
  shownDays: ShownDays;
  /** The columns of the timeline: in a day split into resources, a move sideways is to the next one. */
  columns: readonly TimelineColumn<CalendarDate>[];
  resources: readonly CalendarResource[] | undefined;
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
  const { rootRef, dateUtils, eventMap, buildEvents, limits, timeStep, view, viewValue, startWeek, shownDays } = params;
  const { columns, resources, onEventChange, changeViewValue, formatTime, showFocus } = params;
  const messages = useMessages();

  const [announcement, setAnnouncement] = useState<ReactNode>("");
  // the change of an event by a key, until `items` have it
  const pendingRef = useRef<PendingChange<CalendarDate> | null>(null);
  const refocusRef = useRef<EventKey | null>(null);
  // the resource the focus goes to: an event of several has a card in the column of each
  const resourceRef = useRef<ColumnResource>(undefined);

  const handleEventMap = useEventCallback((events: EventMap<unknown, CalendarDate>) => {
    const pending = pendingRef.current;
    if (!pending) return;
    const { event: before } = pending;
    const hasGoneOn = rootRef.current !== null && isFocusElsewhere(rootRef.current, before.key);
    const event = hasGoneOn
      ? null
      : followChange(dateUtils, pending, { view, viewValue, eventMap: events }, buildEvents);
    if (event === "pending") return;
    pendingRef.current = null;
    if (!event) return;
    refocusRef.current = event.key;
    const time = formatEventRange(dateUtils, event, formatTime);
    const names =
      !shallowEqual(before.resources, event.resources) &&
      formatEventResources(event.resources, columns, resources, messages.noResource);
    // an array: `formatTime` may give an element of the page's
    setAnnouncement(names ? [`${names}, `, <Fragment key="time">{time}</Fragment>] : time);
    if (!isEventInRange(dateUtils, event, getViewRange(dateUtils, view, viewValue, startWeek, shownDays))) {
      changeViewValue(event.date, view);
    }
  });
  // before the next task: an occurrence that has left the dates shown is not taken for a deleted one
  useIsomorphicLayoutEffect(() => handleEventMap(eventMap), [eventMap, handleEventMap]);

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
    const isActiveCard = cards.some((element) => element === active);
    if (!isActiveCard && active && active !== root.ownerDocument.body) {
      // the user went on to something else meanwhile
      refocusRef.current = null;
      return;
    }
    // moved to another resource: its card there
    const attribute = getResourceAttribute(resourceRef.current);
    const own = cards.filter((element) => element.closest<HTMLElement>("[data-key]")?.dataset.resource === attribute);
    const card = own.find((element) => element === active) ?? own[0] ?? cards[0];
    if (!card) return;
    refocusRef.current = null;
    if (card !== active) card.focus({ preventScroll: true });
    showFocus(key);
    // jsdom has none
    card.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  const handleEventKey = useEventCallback((key: EventKey, e: KeyboardEvent, resource?: ColumnResource): boolean => {
    const event = eventMap.get(key);
    const change =
      event &&
      getEventKeyChange(dateUtils, event, e, { ...limits, view, timeStep, columns, resource, shown: shownDays });
    if (change === undefined) return false;
    // also where the event cannot go: Alt and the left arrow is the browser's "Back"
    e.preventDefault();
    showFocus(key);
    if (event && change) {
      const target = resolveEventChange(dateUtils, change.date, change.info, event.allDay);
      pendingRef.current = { event, target, view, viewValue };
      const { resources: moved } = change.info;
      const before = getEventColumnResources(event.resources, columns);
      resourceRef.current = moved
        ? getEventColumnResources(moved, columns).find((id) => !before.includes(id))
        : resource;
      onEventChange(key, change.date, change.info);
    }
    return true;
  });

  /** A change by the pointer: one by a key before it is over. */
  const handleEventChange = useEventCallback((key: EventKey, date: CalendarDate, info: EventChangeInfo) => {
    pendingRef.current = null;
    onEventChange(key, date, info);
  });

  return { announcement, handleEventKey, handleEventChange };
}
