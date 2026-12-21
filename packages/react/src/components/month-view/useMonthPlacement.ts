import type { CalendarDate, EventChangeInfo } from "@weekwise/core";
import { useMemo } from "react";

import { canCoverDates, fitsTimeFrameDates, isPastDay } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";

export interface MonthPlacement {
  /** Whether an event may start on `date`: it can be edited, and with a time frame it is not past. */
  canStartOn: (date: CalendarDate) => boolean;
  /**
   * Whether an event at `date` changed by `info` may be there: every day it covers can be edited,
   * and with a time frame it keeps to it as on the timeline (see `fitsTimeFrameDates`).
   */
  fits: (date: CalendarDate, info: EventChangeInfo, wasAllDay?: boolean) => boolean;
}

/** Where an event may go in the month view: moved, stretched, created or dropped from elsewhere. */
export default function useMonthPlacement(): MonthPlacement {
  const { disabled, getIsDayDisabled, preventOutBoundsChanges, hourMin, hourMax } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  return useMemo(() => {
    const canEditDay = (date: CalendarDate) => !disabled && !getIsDayDisabled?.(date);
    const bounds = { hourMin, hourMax, hideMinMaxTime: false };
    return {
      canStartOn: (date) => canEditDay(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date)),
      fits: (date, info, wasAllDay = false) =>
        canCoverDates(dateUtils, date, info, canEditDay) &&
        (!preventOutBoundsChanges || fitsTimeFrameDates(dateUtils, date, info, bounds, wasAllDay)),
    };
  }, [dateUtils, disabled, getIsDayDisabled, hourMax, hourMin, preventOutBoundsChanges]);
}
