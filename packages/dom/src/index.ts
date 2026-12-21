import "./styles.css";

export { createCalendar } from "./createCalendar";
export { createCalendarBase } from "./createCalendarBase";
export { dayView } from "./views/dayView";
export { weekView } from "./views/weekView";
export { monthView } from "./views/monthView";
export { yearView } from "./views/yearView";
export { sidebar } from "./views/sidebar";
// a store to share with the page: its sources drop on the calendar, the calendar's events on its targets
export { createDragAndDropApi } from "@weekwise/dnd";
export type {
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
  SidebarContent,
  SidebarDefinition,
  SidebarOptions,
  SidebarRenderProps,
  YearViewOptions,
} from "./types";
export {
  excludeOccurrence,
  formatRecurrenceRule,
  isWholeDays,
  moveRecurrence,
  parseRecurrenceRule,
  splitRecurrence,
  WEEKWISE_EVENT_TYPE,
} from "@weekwise/core";
export type {
  CalendarView,
  DateAdapter,
  DayWeekViewOptions,
  EventKey,
  EventOccurrence,
  EventPreview,
  Occurrence,
  Recurrence,
  RecurrenceFrequency,
  MonthDay,
  WeekOfMonth,
  WeekDay,
  WeekwiseEventDragData,
} from "@weekwise/core";
