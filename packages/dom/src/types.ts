import type { CalendarMessages, CalendarView, DateAdapter, EventKey, WeekDay } from "@weekwise/core";

/** What an event renderer may return: text or a DOM node. */
export type EventContent = string | Node;

/**
 * Options of {@link createCalendar}. `TDate` is the adapter's date type: `Date` for the
 * date-fns, Day.js and Luxon adapters, `Temporal.ZonedDateTime` for the Temporal one.
 * Every date the calendar takes or gives is of that type.
 */
export interface CalendarOptions<TValue, TDate = Date> {
  /**
   * TDate adapter, e.g. `new DateFnsAdapter({ locale: ru })` from `@weekwise/adapter-date-fns`.
   * Its locale also selects the interface language: `update({ adapter })` switches both.
   */
  adapter: DateAdapter<TDate>;
  /**
   * Interface strings on top of the built-in translation for the adapter's locale:
   * a few words to change, or every string for a language without a translation.
   */
  messages?: Partial<CalendarMessages>;
  /** Event data. */
  items?: TValue[];
  /** Resolves an item to its time span. */
  eventTimeFrameResolver?: (item: TValue) => { start: TDate; end: TDate };
  /** Resolves an item to a unique key. Defaults to the item's position. */
  eventKeyResolver?: (item: TValue) => EventKey;
  /** Renders an event's content. Defaults to the event key. */
  renderEvent?: (item: TValue, view: CalendarView) => EventContent;
  /** Extra CSS class(es) for an event element, e.g. to color events by category. */
  eventClassName?: (item: TValue) => string | undefined;
  /** Current view (defaults to `"week"`). */
  view?: CalendarView;
  /** Visible date (defaults to today). */
  viewValue?: TDate;
  /** First day of the week. Defaults to the adapter's locale (`weekStartsOn`). */
  startWeek?: WeekDay;
  /** Minutes per timeline step (defaults to `15`). */
  timeStep?: number;
  /** Visible hour range. When set, changes are constrained to the range. */
  timeFrame?: { hourMin?: number; hourMax?: number };
  /** Hides time outside the `timeFrame`. */
  hideMinMaxTime?: boolean;
  /** Disables interactions. */
  disabled?: boolean;
  /** Makes the timeline scroll inside the calendar instead of growing. */
  scrollable?: boolean;
  /** Height of one hour row in pixels. Defaults to `60`, `44` in a compact calendar, `40` in a narrow one. */
  rowHeight?: number;
  /** Disables a day for event creation and drop. */
  getIsDayDisabled?: (date: TDate) => boolean;
  /** Customizes the drag/resize/create preview label. */
  pointerPreviewFormat?: (from: TDate, to: TDate) => string;
  /** An event was moved or resized. */
  onEventChange?: (item: TValue, start: TDate, end: TDate) => void;
  /** A new event was drawn on the timeline (or a month day was double-clicked). */
  onEventCreate?: (start: TDate, end: TDate) => void;
  /** An event was double-clicked, or Enter was pressed on it. */
  onEventEdit?: (item: TValue) => void;
  /** Delete or Backspace was pressed on a focused event. */
  onEventDelete?: (item: TValue) => void;
  /** The user switched the view. */
  onChangeView?: (view: CalendarView) => void;
  /** The user navigated to another date. */
  onChangeViewValue?: (viewValue: TDate, view: CalendarView) => void;
}

export interface CalendarInstance<TValue, TDate = Date> {
  /** Root element the calendar renders into. */
  readonly element: HTMLElement;
  readonly view: CalendarView;
  readonly viewValue: TDate;
  /** Merges new options and re-renders. Passing `view`/`viewValue` does not fire change callbacks. */
  update(options: Partial<CalendarOptions<TValue, TDate>>): void;
  setView(view: CalendarView): void;
  setViewValue(date: TDate): void;
  next(): void;
  prev(): void;
  today(): void;
  /** Removes the calendar, its listeners and timers. */
  destroy(): void;
}
