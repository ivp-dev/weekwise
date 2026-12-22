import {
  canCoverDates,
  fitsTimeFrameDates,
  getEventDataDayCount,
  isPastDay,
  keepsToDays,
  type CalendarDate,
  type EventChangeInfo,
  type EventData,
} from "@weekwise/core";

import type { ViewContext } from "./context";

/** Where an event may go in the month view and the row of all-day events. */
export interface MonthPlacement {
  /** Whether an event may start on `date`: it can be edited, and with a time frame it is not past. */
  canStartOn: (date: CalendarDate) => boolean;
  /**
   * Whether an event at `date` changed by `info` may be there: every day it covers can be edited,
   * with a time frame it keeps to it (see `fitsTimeFrameDates`), and without `allowAcrossMidnight`
   * it reaches no more days than `original` did (one for a new event or a drop from elsewhere).
   */
  fits: (
    date: CalendarDate,
    info: EventChangeInfo,
    original?: Pick<EventData<unknown, CalendarDate>, "date" | "duration" | "allDay">
  ) => boolean;
}

export function createMonthPlacement(ctx: ViewContext): MonthPlacement {
  const { dateUtils } = ctx;
  const canEditDay = (date: CalendarDate) => !ctx.disabled && !ctx.isDayDisabled(date);
  return {
    canStartOn: (date) => canEditDay(date) && !(ctx.preventOutBoundsChanges && isPastDay(dateUtils, date)),
    fits: (date, info, original) => {
      const wasAllDay = original?.allDay ?? false;
      const days = original && !original.allDay ? getEventDataDayCount(dateUtils, original) : 1;
      return (
        canCoverDates(dateUtils, date, info, canEditDay) &&
        (!ctx.preventOutBoundsChanges || fitsTimeFrameDates(dateUtils, date, info, ctx.bounds, wasAllDay, original)) &&
        (ctx.allowAcrossMidnight || keepsToDays(dateUtils, date, info, days, wasAllDay))
      );
    },
  };
}
