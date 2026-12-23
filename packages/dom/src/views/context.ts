import type { DragAndDropApi, DragAndDropState, DropItem, IDragTypes } from "@weekwise/dnd";

import type { EventPart, ExternalDrag } from "../types";
import {
  getEventDragData,
  getResourceAttribute,
  parseResourceAttribute,
  readEventDragData,
  WEEKWISE_EVENT_TYPE,
} from "@weekwise/core";
import type {
  CalendarDate,
  CalendarMessages,
  CalendarResource,
  CalendarSize,
  CalendarView,
  ColumnResource,
  DateAdapter,
  EventChangeInfo,
  EventData,
  EventKey,
  EventMap,
  PinnedLanes,
  ResourceOrder,
  ShownDays,
  TimeBounds,
  TimelineColumn,
  WeekDay,
} from "@weekwise/core";

/**
 * Everything a view needs to render and to report user actions. Dates are the adapter's,
 * opaque here: only the adapter reads or changes them.
 */
export interface ViewContext {
  dateUtils: DateAdapter<CalendarDate>;
  view: CalendarView;
  /** The views offered, in the order of their tabs. */
  views: readonly CalendarView[];
  viewValue: CalendarDate;
  /** The day the user last picked; it stays selected across views. */
  selectedDate: CalendarDate;
  startWeek: WeekDay;
  /** The days shown: the ones hidden, and how many in a row in the week view. */
  shownDays: ShownDays;
  /** Interface strings in the adapter's language. */
  messages: CalendarMessages;
  timeStep: number;
  /** Layout for the width of the calendar's container. */
  size: CalendarSize;
  hourHeight: number;
  bounds: TimeBounds;
  /** True when a `timeFrame` is set: edits must stay inside it and not go into the past. */
  preventOutBoundsChanges: boolean;
  /** Whether a change may take an event across midnight (`allowAcrossMidnight`). */
  allowAcrossMidnight: boolean;
  scrollable: boolean;
  disabled: boolean;
  eventMap: EventMap<unknown, CalendarDate>;
  isDayDisabled(date: CalendarDate): boolean;
  /** What events belong to (`resources`). */
  resources: readonly CalendarResource[];
  /** The order of the columns of resources; undefined in a view with one column a day. */
  resourceOrder: ResourceOrder | undefined;
  /** The columns of the day and week views: a day each or, with resources, a resource's day each. */
  columns: readonly TimelineColumn<CalendarDate>[];
  /** The resource of the column the dragged event was taken from; set as a drag starts. */
  grabbedResource: ColumnResource;
  /** The card of an event, or of a part of it: the user's `renderEvent`, its text in the calendar's card. */
  renderEventContent(event: EventData<unknown, CalendarDate>, part: Omit<EventPart<CalendarDate>, "occurrence">): Node;
  /** True with `eventAllDayResolver`: the day and week views show the row of all-day events. */
  allDayRow: boolean;
  /** The row of all-day events shows all its lanes; it stays so across views and re-renders. */
  allDayExpanded: boolean;
  /** Expands or collapses the row of all-day events. */
  setAllDayExpanded(expanded: boolean): void;
  /** Content of a month day from the month view's `renderDay`; undefined without it. */
  renderMonthDay?: (date: CalendarDate, events: EventData<unknown, CalendarDate>[]) => Node | null;
  /** Reports a click on a month day; undefined without the month view's `onDayClick`. */
  dayClick?: (date: CalendarDate) => void;
  /** The mark of a year day from the year view's `renderDay`; undefined without it. */
  renderYearDay?: (date: CalendarDate, events: EventData<unknown, CalendarDate>[]) => Node | null;
  /** Reports a click on a year day; undefined without the year view's `onDayClick`. */
  yearDayClick?: (date: CalendarDate) => void;
  /** Label for the pointer preview of a timeline range. */
  previewText(date: CalendarDate, top: number, height: number): string;
  changeEvent(key: EventKey, date: CalendarDate, info: EventChangeInfo): void;
  createEvent(date: CalendarDate, info: EventChangeInfo): void;
  editEvent(key: EventKey): void;
  deleteEvent(key: EventKey): void;
  /**
   * Moves or resizes an event by a key pressed on it, on its card in the column of `resource`;
   * whether the key was one for that.
   */
  changeEventByKey(key: EventKey, e: KeyboardEvent, resource?: ColumnResource): boolean;
  /** The event last changed, by the pointer or the keyboard: not collapsed into "+N more". */
  heldEventKey: EventKey | undefined;
  /** The lanes of the event last stretched, in the month or the row of all-day events: it stays in them. */
  pinnedLanes: PinnedLanes | null;
  pinLanes(pinned: PinnedLanes): void;
  setView(view: CalendarView): void;
  setViewValue(date: CalendarDate): void;
  /** Shows `date` in `view`, e.g. a day clicked in the year view. */
  openView(view: CalendarView, date: CalendarDate): void;
  next(): void;
  prev(): void;
  today(): void;
  /** Re-renders the calendar (e.g. to drop an un-applied drag result). */
  refresh(): void;
  /**
   * Runs once the view is in the page, before it is scrolled back to where it was: for what has to be
   * measured, and changes how far it scrolls.
   */
  onMount(fn: () => void): void;
  /** Registers teardown for the current render (timers, document listeners). */
  onCleanup(fn: () => void): void;
  /**
   * The calendar's drag and drop (`@weekwise/dnd`, pointer input): events are its drag sources,
   * the timeline, the row of all-day events and the month's days its drop targets.
   */
  dnd: DragAndDropApi;
  /** The drag type of this calendar's own events: their key, as in `data-key`. */
  eventDragType: string;
  /** Whether a drag from elsewhere, of these types, may drop on the calendar (`acceptExternalDrop`). */
  acceptsExternalDrop(types: IDragTypes): boolean;
  /** Minutes a drop from elsewhere lasts on the timeline. */
  externalDropDuration: number;
  /** The card of a drag from elsewhere on the timeline or a day of the month (`renderExternalDrop`), or null for none. */
  renderExternalDrop(drag: ExternalDrag, part: EventPart<CalendarDate>): Node | null;
  /** Reports a drop from elsewhere, at a day and minutes into it (`onExternalDrop`). */
  dropExternal(date: CalendarDate, info: EventChangeInfo, items: DropItem[]): void;
}

/**
 * The items of a dragged event element: its key, under the calendar's own type, and the event as
 * `WEEKWISE_EVENT_TYPE` for the drop targets of the page, grabbed `grab` minutes after its start
 * on a timeline.
 */
export function eventDragItems(
  ctx: ViewContext,
  element: HTMLElement,
  grab?: (event: EventData<unknown, CalendarDate>) => number
) {
  const key = element.dataset.key ?? "";
  const event = ctx.eventMap.get(parseKeyString(key, ctx));
  return [
    {
      [ctx.eventDragType]: key,
      ...(event && { [WEEKWISE_EVENT_TYPE]: getEventDragData(ctx.dateUtils, event, grab?.(event)) }),
    },
  ];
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

/** The cursor of a drag: grabbing where it can drop, not allowed elsewhere. */
export const dragCursorOf = (ctx: ViewContext) =>
  ctx.dnd.getState().droppable.dropOperation === "cancel" ? "not-allowed" : "grabbing";

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Calls `update` as each minute begins, while the current render is shown. */
export function onMinute(ctx: ViewContext, update: () => void) {
  // A chain of timeouts (not setInterval) re-aligns after throttling or sleep instead of drifting.
  let tick: ReturnType<typeof setTimeout>;
  const schedule = () => {
    tick = setTimeout(
      () => {
        update();
        schedule();
      },
      60_000 - (Date.now() % 60_000) + 50
    );
  };
  schedule();

  // Catch up immediately when the tab becomes visible again (e.g. after sleep).
  const handleVisibility = () => document.visibilityState === "visible" && update();
  document.addEventListener("visibilitychange", handleVisibility);

  ctx.onCleanup(() => {
    clearTimeout(tick);
    document.removeEventListener("visibilitychange", handleVisibility);
  });
}

/** Calls `update` when "today" moves, at the next midnight in the adapter's time zone. */
export function onMidnight({ dateUtils, onCleanup }: ViewContext, update: () => void) {
  const midnight = dateUtils.toMillis(dateUtils.addDays(dateUtils.getToday(), 1));
  const rollover = setTimeout(update, midnight - Date.now() + 1000);
  onCleanup(() => clearTimeout(rollover));
}

/** Shows the focus ring on every part of the event of this `data-key`, and on no other event. */
export function showEventFocus(root: HTMLElement, key: string | undefined) {
  for (const part of root.querySelectorAll<HTMLElement>("[data-key]")) {
    part.toggleAttribute("data-focused", part.dataset.key === key);
  }
}

/** Shared keyboard and double-click handling of event elements. */
export function bindEventShortcuts(root: HTMLElement, selector: string, ctx: ViewContext) {
  const keyOf = (target: EventTarget | null) => {
    const element = (target as Element | null)?.closest<HTMLElement>(selector);
    return element ? ctx.eventMap.get(parseKey(element, ctx))?.key : undefined;
  };

  root.addEventListener("dblclick", (e) => {
    const key = keyOf(e.target);
    if (key !== undefined) {
      e.stopPropagation();
      if (!ctx.disabled) ctx.editEvent(key);
    }
  });

  root.addEventListener("keydown", (e) => {
    if (ctx.disabled || e.target !== (e.target as Element).closest(selector)) return;
    const key = keyOf(e.target);
    if (key === undefined || ctx.changeEventByKey(key, e, resourceOf(e.target as HTMLElement, ctx))) return;
    if (e.key === "Enter") {
      e.preventDefault();
      ctx.editEvent(key);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      ctx.deleteEvent(key);
    }
  });

  // An event drawn in several parts, across midnight or across weeks, shows its focus ring on each,
  // though the focus is on one of them.
  const keyOfRing = (target: EventTarget | null) =>
    target instanceof HTMLElement && target.matches(`${selector}:focus-visible`) ? target.dataset.key : undefined;
  root.addEventListener("focusin", (e) => showEventFocus(root, keyOfRing(e.target)));
  root.addEventListener("focusout", () => showEventFocus(root, undefined));
  // a card focused by the pointer shows its ring once a key is pressed
  root.addEventListener("keyup", (e) => {
    const key = keyOfRing(e.target);
    if (key !== undefined) showEventFocus(root, key);
  });
}

/** Event keys are stored as strings in `data-key`; map them back to the real key type. */
export function parseKey(element: HTMLElement, ctx: ViewContext): EventKey {
  return parseKeyString(element.dataset.key ?? "", ctx);
}

/** Marks a card with the resource of its column. */
export const resourceAttributes = (resource: ColumnResource) => ({ "data-resource": getResourceAttribute(resource) });

/** The resource of the column a card is in. */
export const resourceOf = (element: HTMLElement, ctx: ViewContext): ColumnResource =>
  parseResourceAttribute(element.dataset.resource, ctx.columns);

/** An event key from its string form, as `data-key` and the drag items hold it. */
function parseKeyString(raw: string, ctx: ViewContext): EventKey {
  if (ctx.eventMap.has(raw)) return raw;
  const numeric = Number(raw);
  return ctx.eventMap.has(numeric) ? numeric : raw;
}
