import type { HTMLAttributes, KeyboardEvent, ReactNode, RefAttributes, RefObject } from "react";

import type {
  CalendarDate,
  CalendarResource,
  CalendarSize,
  CalendarView,
  ColumnResource,
  ColumnSegment,
  DateUtils,
  EventChangeInfo,
  EventKey,
  EventMap,
  EventOccurrence,
  EventPreview,
  MonthViewOptions as CoreMonthViewOptions,
  YearViewOptions as CoreYearViewOptions,
  Recurrence,
  ResourceKey,
  ResourceOrder,
  TimelineColumn,
  ViewsOption,
  ShownDays,
  WeekDay,
  WeekwiseEventDragData,
} from "@weekwise/core";

import type { DragAndDropApi, DragItem, DropItem, IDragTypes } from "@weekwise/dnd";

import type { EventResizeActions, ResizeState } from "./hooks/useEventResize";
import type { TimelineDropActions } from "./hooks/useTimelineDrop";
import type { CalendarBaseViews } from "./views/types";

export type {
  AgendaPeriod,
  AgendaViewOptions,
  CalendarResource,
  CalendarView,
  DayViewOptions,
  DayWeekViewOptions,
  EventChangeInfo,
  EventData,
  EventKey,
  EventMap,
  EventOccurrence,
  EventPreview,
  Occurrence,
  Recurrence,
  RecurrenceFrequency,
  ResourceKey,
  ResourceOrder,
  MonthDay,
  WeekOfMonth,
  WeekViewOptions,
  WeekwiseEventDragData,
} from "@weekwise/core";

/**
 * Something dropped on the calendar from elsewhere: where it landed, and its data. On the
 * timeline it lasts `externalDropDuration`; on a day of the month or of the row of all-day
 * events it is all-day. An event of another calendar on the same `dragAndDrop` store lands as a
 * move would: on the timeline it keeps its length and the point it was grabbed at stays under the
 * pointer, one across midnight reaching into the days after (refused where a time frame leaves
 * out the hours it passes); in the row it keeps its days, and on a day of the month its time of
 * day too. `resources`, in a calendar with `resources`, is what the column it landed in is of.
 * Read `items` with `getText(type)` (or `getFile()` for a file).
 */
export type ExternalDrop<TDate = Date> = {
  start: TDate;
  end: TDate;
  allDay: boolean;
  resources?: ResourceKey[];
  items: DropItem[];
};

/**
 * Which part of an event a card shows. An event across midnight is drawn as one card per
 * day (one bar per week in the month view): `isStart` is false on the parts that continue
 * from an earlier one, `isEnd` on the parts that continue into a later one. Use it to
 * flatten the card's edges there. `allDay` is true for an all-day event (see
 * `eventAllDayResolver`): its card has no time to show. `occurrence` is set on each occurrence
 * of a recurring event (see `eventRecurrenceResolver`): the item is the series, and
 * `occurrence.start` is this one's start, for its time and for acting on it alone. `preview` is
 * set while the event is moved or resized: where it would be, were it dropped now, so the card
 * can show its new time.
 */
export type EventPart<TDate = Date> = {
  isStart: boolean;
  isEnd: boolean;
  allDay: boolean;
  occurrence?: EventOccurrence<TDate>;
  /** Where the event would be while it is moved or resized: its new start, end and all-day flag. */
  preview?: EventPreview<TDate>;
};

/**
 * What an event is after the user's change: `allDay` is true when it is an all-day event (it
 * was dropped in the row above the timeline, or was one and stays one), false when it is at a
 * time of day. An all-day event's `start` and `end` are midnights. `occurrence` is set when the
 * user changed one occurrence of a recurring event (see `eventRecurrenceResolver`): the item is
 * the series, and what changes, this occurrence, the following ones or all, is yours to decide.
 * `resources`, in a calendar with `resources`, is everything the event belongs to now, whether that
 * changed or not: moved from one column to another, it has the one in place of the other.
 */
export type EventChangeKind<TDate = Date> = {
  allDay: boolean;
  occurrence?: EventOccurrence<TDate>;
  resources?: ResourceKey[];
};

/**
 * A drag from elsewhere over the calendar, for `renderExternalDrop`: its types, and the event of
 * another calendar on the same store that it carries (`WEEKWISE_EVENT_TYPE`), if any.
 */
export type ExternalDrag = { types: IDragTypes; event: WeekwiseEventDragData | null };

export type EventRenderer<TValue, TDate = Date> = (
  data: TValue,
  view: CalendarView,
  part: EventPart<TDate>
) => ReactNode;
type PointerPreviewRenderer = (date: CalendarDate, start: number, duration: number) => ReactNode;

/** Options of the month view: see `views` in {@link CalendarProps} and `monthView()`. */
export type MonthViewOptions<TValue, TDate = Date> = CoreMonthViewOptions<TValue, TDate, ReactNode>;
/** Options of the year view: see `yearView()`. */
export type YearViewOptions<TValue, TDate = Date> = CoreYearViewOptions<TValue, TDate, ReactNode>;

/** The views offered: see `views` in {@link CalendarProps}. */
export type CalendarViews<TValue, TDate = Date> = ViewsOption<TValue, TDate, ReactNode>;

/**
 * Props of `CalendarBase`, and of `Calendar` but for `views`. `TDate` is the date type of the adapter given to
 * `DateLocalizationProvider`: `Date` for the date-fns, Day.js and Luxon adapters,
 * `Temporal.ZonedDateTime` for the Temporal one. It is inferred from the props
 * (`viewValue`, `eventTimeFrameResolver`…) or can be given: `<Calendar<Event, Temporal.ZonedDateTime>>`.
 */
export type CalendarBaseProps<TValue, TDate = Date> = Omit<HTMLAttributes<HTMLDivElement>, "children"> &
  RefAttributes<HTMLDivElement> & {
    /**
     * Read-only mode: no event can be created, moved, resized, opened (double click, Enter) or
     * deleted (Delete), and nothing dragged from outside is taken. Navigating and switching views
     * still work. To lock only some days, use `getIsDayDisabled`.
     */
    disabled?: boolean;
    timeFrame?: { hourMin?: number; hourMax?: number };
    /**
     * Whether the user may take an event across midnight, by resizing it or dropping one from
     * elsewhere. Defaults to `true`. With `false` a resized edge stays in the days the event covers,
     * a drop from elsewhere across midnight is refused, and in the month view an event at a time of
     * day is not stretched into other days. Events across midnight in `items` show as they are.
     */
    allowAcrossMidnight?: boolean;
    defaultView?: CalendarView;
    view?: CalendarView;
    viewValue?: TDate;
    defaultViewValue?: TDate;
    /** First day of the week. Defaults to the date adapter's locale (`weekStartsOn`). */
    startWeek?: WeekDay;
    /**
     * Days of the week the week, month and agenda views leave out, e.g. `[0, 6]` for weekends (0 is
     * Sunday), and the arrows of the day view go over. An event across them keeps its length. To
     * show the days but take no events on them, use `getIsDayDisabled`.
     */
    hiddenDays?: readonly WeekDay[];
    items?: TValue[];
    scrollable?: boolean;
    getIsDayDisabled?: (date: TDate) => boolean;
    eventTimeFrameResolver?: (item: TValue) => { start: TDate; end: TDate };
    eventKeyResolver?: (item: TValue) => EventKey;
    /**
     * Whether an item is an all-day event. All-day events cover whole days, from the day of
     * `start` to the day before an `end` at midnight (15 to 17 May: 15 May 00:00 to 18 May
     * 00:00). The day and week views show them in a row above the timeline, given this
     * resolver; `isWholeDays` from `@weekwise/core` tells midnight-to-midnight ranges.
     */
    eventAllDayResolver?: (item: TValue) => boolean;
    /**
     * How an item repeats, if it does: a `Recurrence` (`{ frequency: "weekly", weekDays: [1, 3] }`)
     * or RRULE text (`"FREQ=WEEKLY;BYDAY=MO,WE"`). Each occurrence in the dates shown is then an
     * event of its own, and the callbacks get the occurrence the user acted on.
     */
    eventRecurrenceResolver?: (item: TValue) => Recurrence<TDate> | string | null | undefined;
    /**
     * What events belong to: people, rooms, machines. The day and week views show a column for each
     * with their `resources` option, e.g. `views: { day: { resources: true }, week: { resources: "byDay" } }`.
     */
    resources?: readonly CalendarResource[];
    /** What an item belongs to: the id of one of `resources`, or of several. */
    eventResourceResolver?: (item: TValue) => ResourceKey | readonly ResourceKey[] | null | undefined;
    /**
     * The user moved or resized an event; `kind.allDay` tells whether it is all-day now, and
     * `kind.occurrence` which occurrence it was, for a recurring event.
     */
    onEventChange?: (item: TValue, start: TDate, end: TDate, kind: EventChangeKind<TDate>) => void;
    /** The user drew a new event, on the timeline or in the row of all-day events (`kind.allDay`). */
    onEventCreate?: (start: TDate, end: TDate, kind: EventChangeKind<TDate>) => void;
    /**
     * Whether the calendar takes a drag from elsewhere, by its types (`types.has(type)`): an item
     * of the page dragged with the calendar's `dragAndDrop` store, an event of another calendar
     * sharing it (`WEEKWISE_EVENT_TYPE`), or text or files from another app. Without it the
     * calendar takes none.
     */
    acceptExternalDrop?: (types: IDragTypes) => boolean;
    /** Something `acceptExternalDrop` took was dropped on the calendar. */
    onExternalDrop?: (drop: ExternalDrop<TDate>) => void;
    /** Minutes a drop from elsewhere lasts on the timeline. Defaults to `60`. */
    externalDropDuration?: number;
    /**
     * Content of a drag from elsewhere where it would land, on the timeline or on a day of the
     * month: drawn as a moved event is, in every day it reaches, so an event of another calendar
     * looks as itself there.
     * `part.preview` is where it would be. Without it, or when it returns nothing, the place is
     * highlighted instead.
     */
    renderExternalDrop?: (drag: ExternalDrag, view: CalendarView, part: EventPart<TDate>) => ReactNode;
    /**
     * The drag and drop store of the page (`createDragAndDropApi({ input: "pointer" })` of
     * `@weekwise/dnd`), taken on mount: the page's drag sources drop on the calendar, and its
     * events, which carry `WEEKWISE_EVENT_TYPE`, on the page's drop targets. Defaults to a store
     * of the calendar's own.
     */
    dragAndDrop?: DragAndDropApi;
    /**
     * Delete or Backspace was pressed on a focused event: for a recurring one, `occurrence` is
     * the one deleted. Not in a `disabled` calendar.
     */
    onEventDelete?: (item: TValue, occurrence?: EventOccurrence<TDate>) => void;
    /**
     * An event was double-clicked, or Enter was pressed on it: for a recurring one, `occurrence`
     * is the one opened. Not in a `disabled` calendar.
     */
    onEventEdit?: (item: TValue, occurrence?: EventOccurrence<TDate>) => void;
    /**
     * Renders an event's card, in every view: an element is the whole card, with a look of its own,
     * or the calendar's with the class `ww-event-card`; text is shown in the calendar's card. The
     * place, the focus and the edges stay the calendar's. Defaults to the event key.
     */
    renderEvent?: EventRenderer<TValue, TDate>;
    /**
     * The views the user can switch between, made by `dayView()`, `weekView()`, `monthView()`,
     * `yearView()`, `agendaView()`: only those given are offered, and only their code is in your bundle. With one
     * view the switch is hidden. The tabs always go day, week, month, year, agenda.
     */
    views: CalendarBaseViews<TValue, TDate>;
    /**
     * In place of the toolbar's date navigator (the period's heading with the date picker in a
     * popover): your content, built from `DateNavigator` and `DatePicker`, e.g. the heading alone
     * with the date picker in a column beside the calendar or in a drawer of yours.
     */
    renderDateNavigator?: () => ReactNode;
    pointerPreviewFormat?: (from: TDate, to: TDate) => ReactNode;
    onChangeView?: (view: CalendarView) => void;
    onChangeViewValue?: (viewValue: TDate, currentView: CalendarView) => void;
  };

/**
 * Props of `Calendar`: those of `CalendarBase`, with every view built in. `TDate` is the
 * date type of the adapter: see {@link CalendarBaseProps}.
 */
export type CalendarProps<TValue, TDate = Date> = Omit<CalendarBaseProps<TValue, TDate>, "views"> & {
  /**
   * Options of the views, e.g. `{ week: { timeStep: 30 }, month: { renderDay } }`. Every
   * view is offered: to offer only some, use `CalendarBase`.
   */
  views?: CalendarViews<TValue, TDate>;
};

export type CalendarState<TValue> = {
  rootProps: HTMLAttributes<HTMLDivElement>;
  disabled: boolean;
  view: CalendarView;
  /** The views the user can switch between, in the order of their tabs. */
  views: readonly CalendarView[];
  timeStep: number;
  hideMinMaxTime: boolean;
  scrollable: boolean;
  /** Layout for the width of the calendar's container. */
  size: CalendarSize;
  startWeek: WeekDay;
  /** The days shown: the ones hidden, and how many in a row in the week view. */
  shownDays: ShownDays;
  /** The days of the day and week views from the first to the last, the hidden ones between them too. */
  days: CalendarDate[];
  /** What events belong to (`resources`). */
  resources: readonly CalendarResource[];
  /** The order of the columns of resources; undefined in a view with one column a day. */
  resourceOrder: ResourceOrder | undefined;
  /** The columns of the day and week views: a day each or, with resources, a resource's day each. */
  columns: readonly TimelineColumn<CalendarDate>[];
  viewValue: CalendarDate;
  /** The day the user last picked; it stays selected across views. */
  selectedDate: CalendarDate;
  changeViewValue: (newValue: CalendarDate, currentView: CalendarView) => void;
  changeView: (newView: CalendarView) => void;
  goBackward: () => void;
  goForward: () => void;
  goToday: () => void;
  hourMin: number;
  hourMax: number;
  eventMap: EventMap<TValue, CalendarDate>;
  /** Whether the day and week views show the row of all-day events: `eventAllDayResolver` is given. */
  allDayRow: boolean;
  preventOutBoundsChanges: boolean;
  /** Whether a change may take an event across midnight (`allowAcrossMidnight`). */
  allowAcrossMidnight: boolean;
  onEventCreate: (date: CalendarDate, info: EventChangeInfo) => void;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
  onEventEdit: (key: EventKey) => void;
  onEventDelete: (key: EventKey) => void;
  /**
   * Moves or resizes an event by a key pressed on it, on its card in the column of `resource`;
   * whether the key was one for that.
   */
  onEventKey: (key: EventKey, event: KeyboardEvent, resource?: ColumnResource) => boolean;
  /** The event last changed, by the pointer or the keyboard: not collapsed into "+N more". */
  heldEventKey: EventKey | undefined;
  /** The event focused by the keyboard, as in `data-key`: all its parts show the focus ring. */
  focusedEventKey: string | undefined;
  eventRenderer: RefObject<EventRenderer<TValue, CalendarDate>>;
  /** Height of an hour of the timeline, in pixels. */
  hourHeight: number;
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  pointerPreviewRenderer: RefObject<PointerPreviewRenderer>;
  /** The drag type of this calendar's own events: their payload, which only it moves. */
  eventDragType: string;
  /**
   * The items of a dragged event: `payload` under {@link eventDragType}, and `WEEKWISE_EVENT_TYPE`,
   * grabbed `grab` minutes after its start on a timeline.
   */
  eventDragItems: (key: EventKey, payload: string, grab?: number) => DragItem[];
  /** Whether a drag from elsewhere, of these types, may drop on the calendar (`acceptExternalDrop`). */
  acceptsExternalDrop: (types: IDragTypes) => boolean;
  /** Minutes a drop from elsewhere lasts on the timeline. */
  externalDropDuration: number;
  /** Content of a drag from elsewhere on the timeline or a day of the month (`renderExternalDrop`). */
  externalDropRenderer: RefObject<
    ((drag: ExternalDrag, view: CalendarView, part: EventPart<CalendarDate>) => ReactNode) | undefined
  >;
  /**
   * The event of another calendar on the store that the drag carries, if any: a drop of it keeps
   * its length, and its time of day on a day of the month.
   */
  getDraggedFromElsewhere: () => WeekwiseEventDragData | null;
  /** The payload of this calendar's own event that the drag carries, under {@link eventDragType}. */
  getDraggedPayload: () => string | null;
  /** Reports a drop from elsewhere, at a day and minutes into it (`onExternalDrop`). */
  onExternalDrop: (date: CalendarDate, info: EventChangeInfo, items: DropItem[]) => void;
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
  /** Places and drops a drag from elsewhere, or an event across midnight moved, on the timeline. */
  timelineDrop: TimelineDropActions;
  /** Where a drag from elsewhere would land: one part per column it reaches. */
  externalParts: ColumnSegment[];
};

export type CalendarContextValue<TValue = unknown> = Pick<
  CalendarState<TValue>,
  | "disabled"
  | "eventMap"
  | "allDayRow"
  | "resources"
  | "resourceOrder"
  | "columns"
  | "viewValue"
  | "selectedDate"
  | "changeViewValue"
  | "view"
  | "views"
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
  | "shownDays"
  | "days"
  | "onEventCreate"
  | "onEventChange"
  | "onEventDelete"
  | "onEventEdit"
  | "onEventKey"
  | "heldEventKey"
  | "focusedEventKey"
  | "eventRenderer"
  | "hourHeight"
  | "hideMinMaxTime"
  | "preventOutBoundsChanges"
  | "allowAcrossMidnight"
  | "getIsDayDisabled"
  | "pointerPreviewRenderer"
  | "eventDragType"
  | "eventDragItems"
  | "acceptsExternalDrop"
  | "externalDropDuration"
  | "externalDropRenderer"
  | "getDraggedFromElsewhere"
  | "getDraggedPayload"
  | "onExternalDrop"
>;

export type CalendarContextValues = {
  calendarContextValue: CalendarContextValue;
};

export interface UseCalendarValueParams<TDate = CalendarDate> {
  /** The views the user can switch between; not empty. */
  views: readonly CalendarView[];
  view?: CalendarView;
  defaultView?: CalendarView;
  viewValue?: TDate;
  defaultViewValue?: TDate;
  dateUtils: DateUtils<TDate>;
  startWeek: WeekDay;
  shownDays?: ShownDays;
  onChangeView?: (view: CalendarView) => void;
  onChangeViewValue?: (viewValue: TDate, view: CalendarView) => void;
}

export interface UseNavigationParams<TDate = CalendarDate> {
  view: CalendarView;
  dateUtils: DateUtils<TDate>;
  viewValue: TDate;
  /** The day the user last picked, moved by each step; the view value when out of its period. */
  selectedDate?: TDate;
  startWeek: WeekDay;
  shownDays?: ShownDays;
  changeViewValue: (newValue: TDate, currentView: CalendarView) => void;
}
