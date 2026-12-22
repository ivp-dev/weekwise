import { useMemo } from "react";

import {
  getResourceOrder,
  getTimelineColumns,
  getVisibleDays,
  type CalendarDate,
  type CalendarResource,
  type CalendarView,
  type DateUtils,
  type EventMap,
  type ResourceOrder,
  type ShownDays,
  type WeekDay,
} from "@weekwise/core";

export interface UseTimelineColumnsParams {
  dateUtils: DateUtils<CalendarDate>;
  view: CalendarView;
  viewValue: CalendarDate;
  startWeek: WeekDay;
  shownDays: ShownDays;
  eventMap: EventMap<unknown, CalendarDate>;
  resources: readonly CalendarResource[] | undefined;
  /** The options of the views that split into columns of `resources`. */
  views: { day?: { resources?: boolean }; week?: { resources?: ResourceOrder } };
}

/**
 * The days of the day and week views and the columns they are drawn in: one for each day shown or,
 * with resources, one for each of them a day. Other views have none.
 */
export default function useTimelineColumns(params: UseTimelineColumnsParams) {
  const { dateUtils, view, viewValue, startWeek, shownDays, eventMap, resources, views } = params;
  const resourceOrder = getResourceOrder(view, views, resources);

  const days = useMemo(
    () => (view === "day" || view === "week" ? getVisibleDays(dateUtils, view, viewValue, startWeek, shownDays) : []),
    [dateUtils, shownDays, startWeek, view, viewValue]
  );
  const columns = useMemo(
    () => getTimelineColumns(dateUtils, days, resourceOrder, resources, eventMap, shownDays),
    [dateUtils, days, eventMap, resourceOrder, resources, shownDays]
  );

  return { days, columns, resourceOrder };
}
