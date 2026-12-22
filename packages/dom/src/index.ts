import "./styles.css";

export { createCalendar } from "./createCalendar";
export { createCalendarBase } from "./createCalendarBase";
export { agendaView } from "./views/agendaView";
export { dayView } from "./views/dayView";
export { weekView } from "./views/weekView";
export { monthView } from "./views/monthView";
export { yearView } from "./views/yearView";
// a store to share with the page: its sources drop on the calendar, the calendar's events on its targets
export { createDragAndDropApi } from "@weekwise/dnd";
export type {
  AgendaViewDefinition,
  CalendarBaseInstance,
  CalendarBaseOptions,
  CalendarBaseViews,
  CalendarInstance,
  CalendarOptions,
  DayViewDefinition,
  MonthViewDefinition,
  YearViewDefinition,
  ViewDefinition,
  WeekViewDefinition,
  CalendarViews,
  EventChangeKind,
  EventContent,
  EventPart,
  ExternalDrag,
  ExternalDrop,
  MonthDayContent,
  MonthViewOptions,
  DateNavigatorContent,
  DateNavigatorOptions,
  DateNavigatorRenderProps,
  DatePickerOptions,
  YearViewOptions,
} from "./types";
export {
  builtInMessages,
  excludeOccurrence,
  formatRecurrenceRule,
  isWholeDays,
  moveRecurrence,
  parseRecurrenceRule,
  resolveMessages,
  splitRecurrence,
  WEEKWISE_EVENT_TYPE,
} from "@weekwise/core";
export type {
  AgendaPeriod,
  AgendaViewOptions,
  CalendarMessages,
  CalendarResource,
  CalendarView,
  DateAdapter,
  DateFormatPattern,
  DateFormatPatterns,
  DateUtils,
  DayViewOptions,
  DayWeekViewOptions,
  EventKey,
  EventOccurrence,
  EventPreview,
  Occurrence,
  Recurrence,
  RecurrenceFrequency,
  ResourceKey,
  ResourceOrder,
  MonthDay,
  WeekOfMonth,
  WeekDay,
  WeekViewOptions,
  WeekwiseEventDragData,
} from "@weekwise/core";
