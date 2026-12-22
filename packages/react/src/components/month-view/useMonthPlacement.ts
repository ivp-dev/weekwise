import type { CalendarDate, EventChangeInfo, EventData } from "@weekwise/core";
import { useMemo } from "react";

import { fitsEventLimits, isPastDay, type EventLimits } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";

/** The event a change starts from: whether it was all-day, and the days it reaches. */
export type PlacedEvent = Pick<EventData<unknown, CalendarDate>, "date" | "duration" | "allDay">;

export interface MonthPlacement {
  /** Whether an event may start on `date`: it can be edited, and with a time frame it is not past. */
  canStartOn: (date: CalendarDate) => boolean;
  /**
   * Whether an event at `date` changed by `info` may be there (see `fitsEventLimits`).
   */
  fits: (date: CalendarDate, info: EventChangeInfo, original?: PlacedEvent) => boolean;
}

/** Where an event may go in the month view: moved, stretched, created or dropped from elsewhere. */
export default function useMonthPlacement(): MonthPlacement {
  const { disabled, getIsDayDisabled, preventOutBoundsChanges, allowAcrossMidnight, hourMin, hourMax } =
    useCalendarContext();
  const dateUtils = useCalendarDateUtils();

  return useMemo(() => {
    const canEditDay = (date: CalendarDate) => !disabled && !getIsDayDisabled?.(date);
    const limits: EventLimits<CalendarDate> = {
      bounds: { hourMin, hourMax, hideMinMaxTime: false },
      preventOutBoundsChanges,
      allowAcrossMidnight,
      canEditDay,
    };
    return {
      canStartOn: (date) => canEditDay(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date)),
      fits: (date, info, original) => fitsEventLimits(dateUtils, { date, info }, limits, original),
    };
  }, [allowAcrossMidnight, dateUtils, disabled, getIsDayDisabled, hourMax, hourMin, preventOutBoundsChanges]);
}
