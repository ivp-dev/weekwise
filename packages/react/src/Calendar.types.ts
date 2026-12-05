import type { HTMLAttributes, ReactNode, RefAttributes, RefObject } from "react";

import type {
  CalendarDate,
  CalendarSize,
  CalendarView,
  DateUtils,
  EventChangeInfo,
  EventKey,
  EventMap,
  WeekDay,
} from "@weekwise/core";

import type { EventResizeActions, ResizeState } from "./hooks/useEventResize";

export type { CalendarView, EventChangeInfo, EventData, EventKey, EventMap } from "@weekwise/core";

/**
 * Which part of an event a card shows. An event across midnight is drawn as one card per
 * day (one bar per week in the month view): `isStart` is false on the parts that continue
 * from an earlier one, `isEnd` on the parts that continue into a later one. Use it to
 * flatten the card's edges there.
 */
export type EventPart = { isStart: boolean; isEnd: boolean };

export type EventRenderer<TValue> = (data: TValue, view: CalendarView, part: EventPart) => ReactNode;
type PointerPreviewRenderer = (date: CalendarDate, start: number, duration: number) => ReactNode;

/**
 * Props of {@link Calendar}. `TDate` is the date type of the adapter given to
 * `DateLocalizationProvider`: `Date` for the date-fns, Day.js and Luxon adapters,
 * `Temporal.ZonedDateTime` for the Temporal one. It is inferred from the props
 * (`viewValue`, `eventTimeFrameResolver`…) or can be given: `<Calendar<Event, Temporal.ZonedDateTime>>`.
 */
export type CalendarProps<TValue, TDate = Date> = Omit<HTMLAttributes<HTMLDivElement>, "children"> &
  RefAttributes<HTMLDivElement> & {
    disabled?: boolean;
    hideMinMaxTime?: boolean;
    timeFrame?: { hourMin?: number; hourMax?: number };
    defaultView?: CalendarView;
    view?: CalendarView;
    viewValue?: TDate;
    defaultViewValue?: TDate;
    /** First day of the week. Defaults to the date adapter's locale (`weekStartsOn`). */
    startWeek?: WeekDay;
    timeStep?: number;
    items?: TValue[];
    scrollable?: boolean;
    getIsDayDisabled?: (date: TDate) => boolean;
    eventTimeFrameResolver?: (item: TValue) => { start: TDate; end: TDate };
    eventKeyResolver?: (item: TValue) => EventKey;
    onEventChange?: (item: TValue, start: TDate, end: TDate) => void;
    onEventCreate?: (start: TDate, end: TDate) => void;
    onEventDelete?: (item: TValue) => void;
    onEventEdit?: (item: TValue) => void;
    children: EventRenderer<TValue>;
    pointerPreviewFormat?: (from: TDate, to: TDate) => ReactNode;
    onChangeView?: (view: CalendarView) => void;
    onChangeViewValue?: (viewValue: TDate, currentView: CalendarView) => void;
  };

export type CalendarState<TValue> = {
  rootProps: HTMLAttributes<HTMLDivElement>;
  disabled: boolean;
  view: CalendarView;
  timeStep: number;
  hideMinMaxTime: boolean;
  scrollable: boolean;
  /** Layout for the width of the calendar's container. */
  size: CalendarSize;
  startWeek: WeekDay;
  viewValue: CalendarDate;
  changeViewValue: (newValue: CalendarDate, currentView: CalendarView) => void;
  changeView: (newView: CalendarView) => void;
  goBackward: () => void;
  goForward: () => void;
  goToday: () => void;
  hourMin: number;
  hourMax: number;
  eventMap: EventMap<TValue, CalendarDate>;
  preventOutBoundsChanges: boolean;
  onEventCreate: (date: CalendarDate, info: EventChangeInfo) => void;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
  onEventEdit: (key: EventKey) => void;
  onEventDelete: (key: EventKey) => void;
  eventRenderer: RefObject<EventRenderer<TValue>>;
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  pointerPreviewRenderer: RefObject<PointerPreviewRenderer>;
};

export type DayWeekViewContextValue = {
  viewportRef: RefObject<HTMLDivElement | null>;
  /**
   * Calculate available range in minutes for the given date.
   * By default it returns hourMins and hourMaxs in minutes.
   * If the given date is today bottom edge is current time.
   * If hideMinMaxTime is true bottom edge will be zero and
   * top edge will be difference between hourMax and hourMin
   * in minutes.
   */
  getTimeFrame: (date: CalendarDate) => [number, number];
  /** Height of a minute of the timeline, in pixels: an hour row is shorter in a compact calendar. */
  pxPerMinute: number;
  /** Resizes events by their edges, into other days too. */
  resize: EventResizeActions;
  /** The event being resized, if any. */
  resizing: ResizeState | null;
};

export type CalendarContextValue<TValue = unknown> = Pick<
  CalendarState<TValue>,
  | "disabled"
  | "eventMap"
  | "viewValue"
  | "changeViewValue"
  | "view"
  | "hourMin"
  | "hourMax"
  | "goBackward"
  | "goForward"
  | "goToday"
  | "changeView"
  | "timeStep"
  | "scrollable"
  | "size"
  | "startWeek"
  | "onEventCreate"
  | "onEventChange"
  | "onEventDelete"
  | "onEventEdit"
  | "eventRenderer"
  | "hideMinMaxTime"
  | "preventOutBoundsChanges"
  | "getIsDayDisabled"
  | "pointerPreviewRenderer"
>;

export type CalendarContextValues = {
  calendarContextValue: CalendarContextValue;
};

export interface UseCalendarValueParams<TDate = CalendarDate> {
  view?: CalendarView;
  defaultView?: CalendarView;
  viewValue?: TDate;
  defaultViewValue?: TDate;
  dateUtils: DateUtils<TDate>;
  startWeek: WeekDay;
  onChangeView?: (view: CalendarView) => void;
  onChangeViewValue?: (viewValue: TDate, view: CalendarView) => void;
}

export interface UseNavigationParams<TDate = CalendarDate> {
  view: CalendarView;
  dateUtils: DateUtils<TDate>;
  viewValue: TDate;
  startWeek: WeekDay;
  changeViewValue: (newValue: TDate, currentView: CalendarView) => void;
}
