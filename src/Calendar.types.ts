import type {
  HTMLAttributes,
  ReactNode,
  RefAttributes,
  RefObject,
} from "react";

import type { DateUtils, WeekDay } from "./date-localization";
import { T } from "vitest/dist/chunks/environment.LoooBwUu.js";

export type CalendarView = "day" | "week" | "month";

export type EventRenderer<TValue> = (data: TValue, view: CalendarView) => ReactNode;
type PointerPreviewRenderer = (date: Date, start: number, duration: number) => ReactNode;

export type CalendarProps<TValue> = Omit<HTMLAttributes<HTMLDivElement>, "children"> &
  RefAttributes<HTMLDivElement> & {
  disabled?: boolean;
  hideMinMaxTime?: boolean;
  timeFrame?: { hourMin?: number; hourMax?: number };
  defaultView?: CalendarView;
  view?: CalendarView;
  viewValue?: Date;
  defaultViewValue?: Date;
  startWeek?: WeekDay;
  timeStep?: number;
  items?: TValue[];
  scrollable?: boolean;
  getIsDayDisabled?: (date: Date) => boolean;
  eventTimeFrameResolver?: (item: TValue) => { start: Date; end: Date };
  eventKeyResolver?: (item: TValue) => EventKey;
  onEventChange?: (item: TValue, start: Date, end: Date) => void;
  onEventCreate?: (start: Date, end: Date) => void;
  onEventDelete?: (item: TValue) => void;
  onEventEdit?: (item: TValue) => void;
  children: EventRenderer<TValue>;
  pointerPreviewFormat?: (from: Date, to: Date) => ReactNode;
  onChangeView?: (view: CalendarView) => void;
  onChangeViewValue?: (viewValue: Date, currentView: CalendarView) => void;
};

export type EventKey = string | number;
export interface EventData<TValue = unknown> {
  key: EventKey;
  date: Date;
  start: number;
  duration: number;
  value: TValue;
}

export type EventMap<TValue> = Map<EventKey, EventData<TValue>>;

export type EventChangeInfo = {
  /**
   * From in minutes
   */
  from: number;
  /**
   * Duration in minutes
   */
  duration: number;
};

export type CalendarState<TValue> = {
  rootProps: HTMLAttributes<HTMLDivElement>;
  disabled: boolean;
  view: CalendarView;
  timeStep: number;
  hideMinMaxTime: boolean;
  scrollable: boolean;
  startWeek: WeekDay;
  viewValue: Date;
  changeViewValue: (newValue: Date, currentView: CalendarView) => void;
  changeView: (newView: CalendarView) => void;
  goBackward: () => void;
  goForward: () => void;
  goToday: () => void;
  hourMin: number;
  hourMax: number;
  eventMap: EventMap<TValue>;
  preventOutBoundsChanges: boolean;
  onEventCreate: (date: Date, info: EventChangeInfo) => void;
  onEventChange: (key: EventKey, date: Date, info: EventChangeInfo) => void;
  onEventEdit: (key: EventKey) => void;
  onEventDelete: (key: EventKey) => void;
  eventRenderer: RefObject<EventRenderer<TValue>>;
  getIsDayDisabled?: (date: Date) => boolean;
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
  getTimeFrame: (date: Date) => [number, number];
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

export interface UseCalendarValueParams {
  view?: CalendarView;
  defaultView?: CalendarView;
  viewValue?: Date;
  defaultViewValue?: Date;
  dateUtils: DateUtils;
  startWeek: WeekDay;
  onChangeView?: (view: CalendarView) => void;
  onChangeViewValue?: (viewValue: Date, view: CalendarView) => void;
}

export interface UseNavigationParams {
  view: CalendarView;
  dateUtils: DateUtils;
  viewValue: Date;
  startWeek: WeekDay;
  changeViewValue: (newValue: Date, currentView: CalendarView) => void;
}