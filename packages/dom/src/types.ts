import type {
  AgendaViewOptions,
  CalendarMessages,
  CalendarResource,
  CalendarView,
  DateAdapter,
  EventKey,
  EventOccurrence,
  EventPreview,
  Recurrence,
  MonthViewOptions as CoreMonthViewOptions,
  YearViewOptions as CoreYearViewOptions,
  DayViewOptions,
  ResourceKey,
  WeekViewOptions,
  ViewsOption,
  WeekDay,
  WeekwiseEventDragData,
} from "@weekwise/core";

import type { DragAndDropApi, DropItem, IDragTypes } from "@weekwise/dnd";

import type { ViewContext } from "./views/context";

/** What an event renderer may return: text or a DOM node. */
export type EventContent = string | Node;

/**
 * Which part of an event `renderEvent` draws: an event across several days is drawn once a day
 * (or once a week in the month view), and `isStart` / `isEnd` tell whether this part holds its
 * start or its end. `allDay` is true for an all-day event (see `eventAllDayResolver`): it has no
 * time to show. `occurrence` is set on each occurrence of a recurring event (see
 * `eventRecurrenceResolver`): the item is the series, and `occurrence.start` is this one's start,
 * for its time and for acting on it alone. `preview` is set while the event is moved or resized:
 * where it would be, were it dropped now, so the content can show its new time.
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
 * A drag from elsewhere over the calendar, for `renderExternalDrop`: its types, and the event of
 * another calendar on the same store that it carries (`WEEKWISE_EVENT_TYPE`), if any.
 */
export type ExternalDrag = { types: IDragTypes; event: WeekwiseEventDragData | null };

/** What the month view's `renderDay` may return: content, or nothing to leave the day plain. */
export type MonthDayContent = EventContent | null | undefined;

/** Options of the month view: see `views` in {@link CalendarOptions}, and `monthView()`. */
export type MonthViewOptions<TValue, TDate = Date> = CoreMonthViewOptions<TValue, TDate, MonthDayContent>;

/** Options of the year view: see `yearView()`. `renderDay` returns the mark under a day's number. */
export type YearViewOptions<TValue, TDate = Date> = CoreYearViewOptions<TValue, TDate, MonthDayContent>;

/**
 * A view for `createCalendarBase`: its name, its options and how it renders. Made by `dayView()`,
 * `weekView()`, `monthView()`, `yearView()` and `agendaView()`; `render` is not for you to call.
 */
export interface ViewDefinition<TName extends CalendarView, TOptions> {
  readonly name: TName;
  readonly options: TOptions;
  /** Renders the view inside the calendar. */
  readonly render: (ctx: ViewContext) => HTMLElement;
}

export type DayViewDefinition = ViewDefinition<"day", DayViewOptions>;
export type WeekViewDefinition = ViewDefinition<"week", WeekViewOptions>;
export type MonthViewDefinition<TValue, TDate = Date> = ViewDefinition<"month", MonthViewOptions<TValue, TDate>>;
export type YearViewDefinition<TValue, TDate = Date> = ViewDefinition<"year", YearViewOptions<TValue, TDate>>;
export type AgendaViewDefinition = ViewDefinition<"agenda", AgendaViewOptions>;

/**
 * The views of `createCalendarBase`: only the views given are offered, so only their code is in
 * your bundle. The tabs always go day, week, month, year, agenda.
 */
export interface CalendarBaseViews<TValue, TDate = Date> {
  day?: DayViewDefinition;
  week?: WeekViewDefinition;
  month?: MonthViewDefinition<TValue, TDate>;
  year?: YearViewDefinition<TValue, TDate>;
  agenda?: AgendaViewDefinition;
}

/** Options of `datePicker()` in `renderDateNavigator`. */
export interface DatePickerOptions {
  /** Smaller, its title before the arrows: e.g. for a column beside the calendar. Defaults to `false`. */
  compact?: boolean;
  /** A date was picked, after the calendar moved there: e.g. to close your drawer. */
  onPick?: () => void;
}

/** Options of `dateNavigator()` in `renderDateNavigator`. */
export interface DateNavigatorOptions {
  /**
   * Opens the date picker in a popover. `false`: the heading alone, e.g. with the date picker in a
   * column of yours. Defaults to `true`.
   */
  picker?: boolean;
}

/**
 * What `renderDateNavigator` gets: the parts of the date navigator, each an element that follows
 * the calendar, updated in place.
 */
export interface DateNavigatorRenderProps {
  /** The period's heading, a button with the date picker in a popover, or alone. */
  dateNavigator(options?: DateNavigatorOptions): HTMLElement;
  /** The date picker, always open: days, months or years, as the calendar's view. */
  datePicker(options?: DatePickerOptions): HTMLElement;
}

/** What `renderDateNavigator` may return: content for the toolbar, or nothing. */
export type DateNavigatorContent = EventContent | null | undefined;

/** The views offered: see `views` in {@link CalendarOptions}. */
export type CalendarViews<TValue, TDate = Date> = ViewsOption<TValue, TDate, MonthDayContent>;

/**
 * Options of `createCalendarBase`, and of `createCalendar` but for `views`. `TDate` is the
 * adapter's date type: `Date` for the date-fns, Day.js and Luxon adapters,
 * `Temporal.ZonedDateTime` for the Temporal one. Every date the calendar takes or gives is of
 * that type.
 */
export interface CalendarBaseOptions<TValue, TDate = Date> {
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
  /**
   * Tells an all-day event: it shows in a row above the timeline of the day and week views,
   * as a bar across its days. Without it every event is at a time of day. `isWholeDays` tells
   * an event from midnight to midnight.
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
   * Renders an event's card, or a part's of it (see {@link EventPart}): an element is the whole
   * card, with a look of its own, or the calendar's with the class `ww-event-card`; text is shown in
   * the calendar's card. The place, the focus and the edges stay the calendar's. Defaults to the
   * event key.
   */
  renderEvent?: (item: TValue, view: CalendarView, part: EventPart<TDate>) => EventContent;
  /**
   * The views the user can switch between, made by `dayView()`, `weekView()`, `monthView()`,
   * `yearView()`, `agendaView()`: only those given are offered, and only their code is in your bundle. With one
   * view the switch is hidden. The tabs always go day, week, month, year, agenda.
   */
  views: CalendarBaseViews<TValue, TDate>;
  /**
   * In place of the toolbar's date navigator (the period's heading with the date picker in a
   * popover): your content, built from `dateNavigator()` and `datePicker()`, e.g. the heading alone
   * with the date picker in a column beside the calendar or in a drawer of yours. Called once, as
   * the calendar is made: the parts follow the calendar, and your content stays across its renders.
   */
  renderDateNavigator?: (props: DateNavigatorRenderProps) => DateNavigatorContent;
  /**
   * Current view. Defaults to `"week"`; a view not offered by `views` shows as week, or as
   * the first view offered without week.
   */
  view?: CalendarView;
  /** Visible date (defaults to today). */
  viewValue?: TDate;
  /** First day of the week. Defaults to the adapter's locale (`weekStartsOn`). */
  startWeek?: WeekDay;
  /**
   * Days of the week the week, month and agenda views leave out, e.g. `[0, 6]` for weekends (0 is Sunday),
   * and the arrows of the day view go over. An event across them keeps its length. To show the days but take
   * no events on them, use `getIsDayDisabled`.
   */
  hiddenDays?: readonly WeekDay[];
  /** Visible hour range. When set, changes are constrained to the range. */
  timeFrame?: { hourMin?: number; hourMax?: number };
  /**
   * Whether the user may take an event across midnight, by resizing it or dropping one from
   * elsewhere. Defaults to `true`. With `false` a resized edge stays in the days the event covers,
   * a drop from elsewhere across midnight is refused, and in the month view an event at a time of
   * day is not stretched into other days. Events across midnight in `items` show as they are.
   */
  allowAcrossMidnight?: boolean;
  /**
   * Read-only mode: no event can be created, moved, resized, opened (double click, Enter) or
   * deleted (Delete), and nothing dragged from outside is taken. Navigating and switching views
   * still work. To lock only some days, use `getIsDayDisabled`.
   */
  disabled?: boolean;
  /** Makes the timeline scroll inside the calendar instead of growing. */
  scrollable?: boolean;
  /** Disables a day for event creation and drop. */
  getIsDayDisabled?: (date: TDate) => boolean;
  /** Customizes the drag/resize/create preview label. */
  pointerPreviewFormat?: (from: TDate, to: TDate) => string;
  /** An event was moved or resized; `kind` tells whether it is all-day now. */
  onEventChange?: (item: TValue, start: TDate, end: TDate, kind: EventChangeKind<TDate>) => void;
  /**
   * A new event was drawn on the timeline or along the row of all-day events, or a month day
   * or a day of that row was double-clicked; `kind` tells whether it is all-day.
   */
  onEventCreate?: (start: TDate, end: TDate, kind: EventChangeKind<TDate>) => void;
  /**
   * Whether the calendar takes a drag from elsewhere, by its types (`types.has(type)`): an item
   * of the page dragged with the calendar's `dragAndDrop` store, an event of another calendar
   * sharing it (`WEEKWISE_EVENT_TYPE`), or text or files from another app. Without it the
   * calendar takes none.
   */
  acceptExternalDrop?: (types: IDragTypes) => boolean;
  /** Something {@link acceptExternalDrop} took was dropped on the calendar. */
  onExternalDrop?: (drop: ExternalDrop<TDate>) => void;
  /** Minutes a drop from elsewhere lasts on the timeline. Defaults to `60`. */
  externalDropDuration?: number;
  /**
   * Content of a drag from elsewhere where it would land, on the timeline or on a day of the
   * month: drawn as a moved event is, in every day it reaches, so an event of another calendar
   * looks as itself there.
   * `part.preview` is where it would be. Without it, or when it returns nothing, the place is
   * highlighted instead. Strings are inserted as text.
   */
  renderExternalDrop?: (
    drag: ExternalDrag,
    view: CalendarView,
    part: EventPart<TDate>
  ) => EventContent | null | undefined;
  /**
   * The drag and drop store of the page (`createDragAndDropApi({ input: "pointer" })` of
   * `@weekwise/dnd`), taken when the calendar is created: the page's drag sources drop on the
   * calendar, and its events, which carry `WEEKWISE_EVENT_TYPE`, on the page's drop targets.
   * Defaults to a store of the calendar's own.
   */
  dragAndDrop?: DragAndDropApi;
  /** An event was double-clicked, or Enter was pressed on it. */
  onEventEdit?: (item: TValue, occurrence?: EventOccurrence<TDate>) => void;
  /** Delete or Backspace was pressed on a focused event. */
  onEventDelete?: (item: TValue, occurrence?: EventOccurrence<TDate>) => void;
  /** The user switched the view. */
  onChangeView?: (view: CalendarView) => void;
  /** The user navigated to another date. */
  onChangeViewValue?: (viewValue: TDate, view: CalendarView) => void;
}

/**
 * Options of {@link createCalendar}: those of `createCalendarBase`, with every view built
 * in. `TDate` is the adapter's date type: see {@link CalendarBaseOptions}.
 */
export interface CalendarOptions<TValue, TDate = Date> extends Omit<CalendarBaseOptions<TValue, TDate>, "views"> {
  /**
   * Options of the views, e.g. `{ week: { timeStep: 30 }, month: { renderDay } }`. Every
   * view is offered: to offer only some, use `createCalendarBase`.
   */
  views?: CalendarViews<TValue, TDate>;
}

/** A calendar made by `createCalendar` or, with `CalendarBaseOptions`, by `createCalendarBase`. */
export interface CalendarInstance<TValue, TDate = Date, TOptions = CalendarOptions<TValue, TDate>> {
  /** Root element the calendar renders into. */
  readonly element: HTMLElement;
  readonly view: CalendarView;
  readonly viewValue: TDate;
  /** Merges new options and re-renders. Passing `view`/`viewValue` does not fire change callbacks. */
  update(options: Partial<TOptions>): void;
  setView(view: CalendarView): void;
  setViewValue(date: TDate): void;
  next(): void;
  prev(): void;
  today(): void;
  /** Removes the calendar, its listeners and timers. */
  destroy(): void;
}

/** A calendar made by `createCalendarBase`. */
export type CalendarBaseInstance<TValue, TDate = Date> = CalendarInstance<
  TValue,
  TDate,
  CalendarBaseOptions<TValue, TDate>
>;
