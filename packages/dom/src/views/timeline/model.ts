import {
  arrangeEventsByDay,
  buildTimeRows,
  canResizeInTimeFrame,
  fromDayMinutes,
  getTimeFrame,
  getTimelineColumnGroups,
  getVisibleDays,
  isPastDay,
  toDayMinutes,
  type CalendarDate,
  type MeasuredEventData as CoreMeasuredEventData,
  type ResizeOptions,
} from "@weekwise/core";

import { DAY_MINUTES, type EventData, type ViewContext } from "../context";

export type MeasuredEventData = CoreMeasuredEventData<unknown, CalendarDate>;

/** `[start, end]` in wall-clock minutes from the first visible day, past midnight too. */
export type MinuteRange = [number, number];

/**
 * The timeline of the day and week views without its elements: its days, columns and hours, the
 * events laid out in them, and where a range of time may go. Minutes "on the timeline" count from
 * its top, under the hours it hides.
 */
export function createTimelineModel(ctx: ViewContext) {
  const { dateUtils, timeStep, bounds, preventOutBoundsChanges, columns, resourceOrder } = ctx;
  const rows = buildTimeRows(dateUtils, timeStep, bounds, preventOutBoundsChanges);
  const totalMinutes = rows.length * 60;
  const days = getVisibleDays(dateUtils, ctx.view, ctx.viewValue, ctx.startWeek, ctx.shownDays);

  const snapDown = (minute: number) => Math.floor(minute / timeStep) * timeStep;
  const snapUp = (minute: number) => Math.ceil(minute / timeStep) * timeStep;
  const snap = (minute: number) => Math.round(minute / timeStep) * timeStep;

  /** Editable range of a day, in timeline minutes, aligned to the time step. */
  const frameOf = (date: CalendarDate): [number, number] => {
    if (!preventOutBoundsChanges) return [0, totalMinutes];
    const [top, bottom] = getTimeFrame(dateUtils, date, bounds);
    return [snapUp(top), Math.min(snapUp(bottom), totalMinutes)];
  };

  const canEditDay = (date: CalendarDate) =>
    !ctx.disabled && !ctx.isDayDisabled(date) && !(preventOutBoundsChanges && isPastDay(dateUtils, date));

  /** How a range may move, resize or land on the timeline (see `resizeEventRange`). */
  const placement: ResizeOptions = {
    dayCount: days.length,
    bounds,
    timeStep,
    acrossMidnight: ctx.allowAcrossMidnight,
    getFrame: (idx) => frameOf(days[idx]),
    canEditDay: (idx) => canEditDay(days[idx]),
  };

  return {
    rows,
    totalMinutes,
    pxPerMinute: ctx.hourHeight / 60,
    /** Hidden hours above the timeline, in minutes. */
    offset: bounds.hideMinMaxTime ? bounds.hourMin * 60 : 0,
    days,
    /** Index of today among `days`, -1 when it is not shown. */
    todayIndex: days.findIndex((day) => dateUtils.isToday(day)),
    columns,
    /** The headings over several columns: a day's over its resources, or a resource's over its days. */
    columnGroups: resourceOrder ? getTimelineColumnGroups(columns, resourceOrder) : [],
    /** The events of each column. */
    events: arrangeEventsByDay(ctx.eventMap, dateUtils, totalMinutes, days, bounds, columns).map(
      ({ events }) => events
    ),
    snapDown,
    snapUp,
    snap,
    frameOf,
    canEditDay,
    placement,

    canResize(event: MeasuredEventData) {
      if (ctx.disabled) return false;
      if (!preventOutBoundsChanges) return true;
      // The whole event: a part shown today may belong to an event from yesterday.
      return canResizeInTimeFrame(dateUtils, ctx.eventMap.get(event.key) ?? event, bounds);
    },

    /** The range of a whole event. */
    rangeOf(event: EventData): MinuteRange {
      const start = toDayMinutes(dateUtils, days[0], event.date);
      return [start, start + event.duration];
    },

    /** A range as a change: the day it starts on, the minutes into that day and the duration. */
    changeOf([start, end]: MinuteRange) {
      const dayStart = Math.floor(start / DAY_MINUTES) * DAY_MINUTES;
      return {
        date: fromDayMinutes(dateUtils, days[0], dayStart),
        info: { from: start - dayStart, duration: end - start },
      };
    },
  };
}

export type TimelineModel = ReturnType<typeof createTimelineModel>;
