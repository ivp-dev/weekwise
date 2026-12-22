import type { CalendarDate, EventChangeInfo, EventData } from "@weekwise/core";
import { useMemo } from "react";

import { canCoverDates, fitsTimeFrameDates, getEventDataDayCount, isPastDay, keepsToDays } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";

/** The event a change starts from: whether it was all-day, and the days it reaches. */
export type PlacedEvent = Pick<EventData<unknown, CalendarDate>, "date" | "duration" | "allDay">;

export interface MonthPlacement {
  /** Whether an event may start on `date`: it can be edited, and with a time frame it is not past. */
  canStartOn: (date: CalendarDate) => boolean;
  /**
   * Whether an event at `date` changed by `info` may be there: every day it covers can be edited,
   * with a time frame it keeps to it as on the timeline (see `fitsTimeFrameDates`; an edge left where
   * it was in `original` is not checked), and without
   * `allowAcrossMidnight` it reaches no more days than `original` did (one for a new event or a
   * drop from elsewhere).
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
    const bounds = { hourMin, hourMax, hideMinMaxTime: false };
    return {
      canStartOn: (date) => canEditDay(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date)),
      fits: (date, info, original) => {
        const wasAllDay = original?.allDay ?? false;
        const days = original && !original.allDay ? getEventDataDayCount(dateUtils, original) : 1;
        return (
          canCoverDates(dateUtils, date, info, canEditDay) &&
          (!preventOutBoundsChanges || fitsTimeFrameDates(dateUtils, date, info, bounds, wasAllDay, original)) &&
          (allowAcrossMidnight || keepsToDays(dateUtils, date, info, days, wasAllDay))
        );
      },
    };
  }, [allowAcrossMidnight, dateUtils, disabled, getIsDayDisabled, hourMax, hourMin, preventOutBoundsChanges]);
}
