export { default } from "./Calendar";
export { default as Calendar } from "./Calendar";
export { default as CalendarBase } from "./CalendarBase";
export { dayView, monthView, weekView, yearView } from "./views";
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
} from "@weekwise/core";
