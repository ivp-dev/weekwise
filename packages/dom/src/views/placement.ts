import {
  fitsEventLimits,
  isPastDay,
  type CalendarDate,
  type EventChangeInfo,
  type EventData,
  type EventLimits,
} from "@weekwise/core";

import type { ViewContext } from "./context";

/** Where an event may go in the month view and the row of all-day events. */
export interface MonthPlacement {
  /** Whether an event may start on `date`: it can be edited, and with a time frame it is not past. */
  canStartOn: (date: CalendarDate) => boolean;
  /**
   * Whether an event at `date` changed by `info` may be there (see `fitsEventLimits`).
   */
  fits: (
    date: CalendarDate,
    info: EventChangeInfo,
    original?: Pick<EventData<unknown, CalendarDate>, "date" | "duration" | "allDay">
  ) => boolean;
}

/** The limits of the calendar's changes, as core's `fitsEventLimits` and `getEventKeyChange` take them. */
export function getEventLimits(ctx: ViewContext): EventLimits<CalendarDate> {
  return {
    bounds: ctx.bounds,
    preventOutBoundsChanges: ctx.preventOutBoundsChanges,
    allowAcrossMidnight: ctx.allowAcrossMidnight,
    canEditDay: (date) => !ctx.disabled && !ctx.isDayDisabled(date),
  };
}

export function createMonthPlacement(ctx: ViewContext): MonthPlacement {
  const { dateUtils } = ctx;
  const limits = getEventLimits(ctx);
  return {
    canStartOn: (date) => limits.canEditDay(date) && !(ctx.preventOutBoundsChanges && isPastDay(dateUtils, date)),
    fits: (date, info, original) => fitsEventLimits(dateUtils, { date, info }, limits, original),
  };
}
