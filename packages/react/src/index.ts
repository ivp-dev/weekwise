export { default } from "./Calendar";
export { default as Calendar } from "./Calendar";
export { default as CalendarBase } from "./CalendarBase";
export { dayView, monthView, weekView, yearView } from "./views";
export { sidebar } from "./sidebar";
export type { SidebarRenderProps, SidebarDefinition, SidebarOptions } from "./sidebar";
export type {
  CalendarBaseViews,
  DayViewDefinition,
  MonthViewDefinition,
  ViewDefinition,
  WeekViewDefinition,
  YearViewDefinition,
} from "./views";
export * from "./Calendar.types";

export {
  DateLocalizationContext,
  DateLocalizationProvider,
  MessagesContext,
  useDateUtils,
  useMessages,
} from "./date-localization";
export type { DateLocalizationProviderProps } from "./date-localization";

export type {
  DateAdapter,
  DateUtils,
  DateFormatPattern,
  DateFormatPatterns,
  CalendarMessages,
  WeekDay,
} from "@weekwise/core";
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
// a store to share with the page: its sources drop on the calendar, the calendar's events on its targets
export { createDragAndDropApi } from "@weekwise/dnd";
