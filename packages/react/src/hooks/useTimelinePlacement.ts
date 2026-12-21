import type { CalendarDate } from "@weekwise/core";
import { useCallback } from "react";

import {
  fromDayMinutes,
  getTimeFrame,
  isPastDay,
  type DateAdapter,
  type ResizeOptions,
  type TimeBounds,
} from "@weekwise/core";

import useCurrentRef from "./useCurrentRef";

const DAY = 24 * 60;

export interface TimelinePlacementParams {
  days: CalendarDate[];
  dateUtils: DateAdapter<CalendarDate>;
  bounds: TimeBounds;
  timeStep: number;
  preventOutBoundsChanges: boolean;
  disabled: boolean;
  getIsDayDisabled?: (date: CalendarDate) => boolean;
  /** Whether a change may take an event across midnight (`allowAcrossMidnight`); defaults to true. */
  allowAcrossMidnight?: boolean;
}

/**
 * Where a range may go on the timeline of `days` (see `resizeEventRange` and `placeEventRange`):
 * the editable range of each day, the days that can be edited, whether a range may cross
 * midnight; and the start of a range as the time preview reads it.
 */
export default function useTimelinePlacement(params: TimelinePlacementParams) {
  const { days, dateUtils, bounds, timeStep, preventOutBoundsChanges, allowAcrossMidnight = true } = params;
  // read when a range is placed: a calendar re-rendered meanwhile has the latest
  const paramsRef = useCurrentRef(params);

  const offset = bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0;
  const timelineMinutes = bounds.hideMinMaxTime ? (bounds.hourMax - bounds.hourMin) * 60 : DAY;

  const getOptions = useCallback(
    (): ResizeOptions => ({
      dayCount: days.length,
      bounds,
      timeStep,
      acrossMidnight: allowAcrossMidnight,
      getFrame: (idx) => {
        if (!preventOutBoundsChanges) return [0, timelineMinutes];
        const [top, bottom] = getTimeFrame(dateUtils, days[idx], bounds);
        return [
          Math.ceil(top / timeStep) * timeStep,
          Math.min(Math.ceil(bottom / timeStep) * timeStep, timelineMinutes),
        ];
      },
      canEditDay: (idx) => {
        const { disabled, getIsDayDisabled } = paramsRef.current;
        return (
          !disabled && !getIsDayDisabled?.(days[idx]) && !(preventOutBoundsChanges && isPastDay(dateUtils, days[idx]))
        );
      },
    }),
    [allowAcrossMidnight, bounds, dateUtils, days, paramsRef, preventOutBoundsChanges, timeStep, timelineMinutes]
  );

  /** Start of a range: its day and the timeline position in it, for the time preview. */
  const previewOf = useCallback(
    (range: [number, number]) => {
      const dayIndex = Math.floor(range[0] / DAY);
      return {
        date: fromDayMinutes(dateUtils, days[0], dayIndex * DAY),
        top: range[0] - dayIndex * DAY - offset,
        duration: range[1] - range[0],
      };
    },
    [dateUtils, days, offset]
  );

  /** A range as a change: the day it starts on and the minutes into that day. */
  const changeOf = useCallback(
    ([start, end]: [number, number]) => {
      const dayIndex = Math.floor(start / DAY);
      return {
        date: fromDayMinutes(dateUtils, days[0], dayIndex * DAY),
        info: { from: start - dayIndex * DAY, duration: end - start },
      };
    },
    [dateUtils, days]
  );

  return { getOptions, previewOf, changeOf, timelineMinutes };
}
