import type { ComponentType } from "react";

import type { AgendaViewOptions, CalendarView, DayViewOptions, WeekViewOptions } from "@weekwise/core";

import type { MonthViewOptions, YearViewOptions } from "../Calendar.types";

/**
 * A view for `CalendarBase`: its name, its options and the component that draws it. Made by
 * `dayView()`, `weekView()`, `monthView()`, `yearView()` and `agendaView()`; the component is not for you to call.
 */
export interface ViewDefinition<TName extends CalendarView, TOptions> {
  readonly name: TName;
  readonly options: TOptions;
  /**
   * Draws the view inside the calendar, from its options. Typed apart from them, so that a
   * month view made without your item type does not change the calendar's.
   */
  readonly component: ComponentType<{ options: never }>;
}

export type DayViewDefinition = ViewDefinition<"day", DayViewOptions>;
export type WeekViewDefinition = ViewDefinition<"week", WeekViewOptions>;
export type MonthViewDefinition<TValue, TDate = Date> = ViewDefinition<"month", MonthViewOptions<TValue, TDate>>;
export type YearViewDefinition<TValue, TDate = Date> = ViewDefinition<"year", YearViewOptions<TValue, TDate>>;
export type AgendaViewDefinition = ViewDefinition<"agenda", AgendaViewOptions>;

/**
 * The views of a `CalendarBase`: only the views given are offered, so only their code is in your
 * bundle. The tabs always go day, week, month, year, agenda.
 */
export interface CalendarBaseViews<TValue, TDate = Date> {
  day?: DayViewDefinition;
  week?: WeekViewDefinition;
  month?: MonthViewDefinition<TValue, TDate>;
  year?: YearViewDefinition<TValue, TDate>;
  agenda?: AgendaViewDefinition;
}
