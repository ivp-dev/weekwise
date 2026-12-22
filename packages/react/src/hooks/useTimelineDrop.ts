import type { CalendarDate } from "@weekwise/core";
import { useMemo } from "react";

import {
  getColumnEventResources,
  isInSeveralColumns,
  isMultiDayRange,
  moveEventResource,
  placeEventRange,
  placeExternalDrop,
  shallowEqual,
  toDayMinutes,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
  type ResourceKey,
  type TimelineColumn,
  type WeekwiseEventDragData,
} from "@weekwise/core";
import type { Coordinates, DropItem, IDragTypes } from "@weekwise/dnd";

import useCurrentRef from "./useCurrentRef";
import useStateRef from "./useStateRef";
import useTimelinePlacement, { type TimelinePlacementParams } from "./useTimelinePlacement";

/** Where a drag over the timeline would land: its range in wall-clock minutes from the first visible day. */
export interface TimelineDropState {
  range: [number, number];
  /** The column under the pointer, whose drop target shows it. */
  column: number;
  /** What the event would belong to there, in a view with columns of resources. */
  resources?: readonly ResourceKey[];
  /** Pointer position, for the time preview. */
  x: number;
  y: number;
  /** The calendar's own event moved, across midnight or in several columns; none for a drag from elsewhere. */
  key?: EventKey;
  /** Whether it can land there: where it cannot, it is drawn blocked. */
  valid: boolean;
  /** The types of a drag from elsewhere: what `renderExternalDrop` draws it by. */
  types?: IDragTypes;
}

export interface TimelineDropActions {
  /**
   * Shows where a drag from elsewhere would land, the pointer at `minute` (timeline minutes) of
   * column `column`, blocked where it cannot; whether it can land there.
   */
  showExternal: (column: number, point: Coordinates, minute: number, types: IDragTypes) => boolean;
  /**
   * Shows where the calendar's own event across midnight, or in the columns of several resources,
   * would move, the pointer at `minute` of column `column`; whether it can go there, `undefined` when the drag is not such an event.
   */
  showMove: (column: number, point: Coordinates, minute: number) => boolean | undefined;
  /**
   * Whether the calendar's own event within one day, drawn under the pointer at `minute` of column
   * `column`, lies all in that day's time frame; `undefined` when the drag is not such an event.
   * Read from the pointer, not from the drag overlay, which is placed after the move.
   */
  fitsUnderPointer: (column: number, minute: number) => boolean | undefined;
  /** The drag left column `column`: what it showed goes. */
  hide: (column: number) => void;
  /** Applies the drop on column `column` where it was shown; whether that column showed one. */
  drop: (column: number, items: DropItem[]) => boolean;
}

interface UseTimelineDropParams extends TimelinePlacementParams {
  /** The columns of the timeline: a day each, or a resource's day. */
  columns: readonly TimelineColumn<CalendarDate>[];
  eventMap: EventMap<unknown, CalendarDate>;
  externalDropDuration: number;
  /** The event the drag carries as `WEEKWISE_EVENT_TYPE`: another calendar's, or this one's. */
  getDraggedFromElsewhere: () => WeekwiseEventDragData | null;
  /** What this calendar's own event carries, as JSON: the resource of the column it was taken from. */
  getDraggedPayload: () => string | null;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
  onExternalDrop: (date: CalendarDate, info: EventChangeInfo, items: DropItem[]) => void;
}

/**
 * Drags over the timeline that land as a whole range, drawn in every day it reaches: a drop from
 * elsewhere, placed as a moved event would be (see `placeExternalDrop`), and the calendar's own
 * event across midnight, which keeps its days wherever its grabbed point is (see
 * `placeEventRange`), or in the columns of several resources, drawn in each. The view draws them from {@link TimelineDropState}; the day under the
 * pointer owns it.
 */
export default function useTimelineDrop(params: UseTimelineDropParams) {
  const { dateUtils, days } = params;
  const [state, setState, stateRef] = useStateRef<TimelineDropState | null>(null);
  const { getOptions, previewOf, changeOf } = useTimelinePlacement(params);
  const paramsRef = useCurrentRef(params);

  const actions = useMemo<TimelineDropActions>(() => {
    /** Keeps `next` unless the day under the pointer already shows the same. */
    const place = (next: TimelineDropState) => {
      const current = stateRef.current;
      const same =
        current?.column === next.column &&
        current.key === next.key &&
        current.valid === next.valid &&
        current.types === next.types &&
        current.range[0] === next.range[0] &&
        current.range[1] === next.range[1] &&
        current.x === next.x &&
        current.y === next.y;
      if (!same) setState(next);
    };

    return {
      showExternal(column, { x, y }, minute, types) {
        const { columns, externalDropDuration, getDraggedFromElsewhere } = paramsRef.current;
        const { range, valid } = placeExternalDrop(
          dateUtils,
          getDraggedFromElsewhere(),
          externalDropDuration,
          columns[column].dayIndex,
          minute,
          getOptions()
        );
        place({ range, column, resources: getColumnEventResources(columns[column].resource), x, y, valid, types });
        return valid;
      },
      showMove(column, { x, y }, minute) {
        const { columns, eventMap, getDraggedFromElsewhere, getDraggedPayload } = paramsRef.current;
        const data = getDraggedFromElsewhere();
        const event = data ? eventMap.get(data.key) : undefined;
        if (!data || !event || event.allDay) return undefined;
        const from = toDayMinutes(dateUtils, event.date, event.date);
        const multiDay = isMultiDayRange([from, from + event.duration]);
        if (!multiDay && !isInSeveralColumns(event.resources, columns)) return undefined;
        const { dayIndex, resource } = columns[column];
        const { range, valid } = placeEventRange(
          event.duration,
          data.grab ?? 0,
          multiDay,
          dayIndex,
          minute,
          getOptions(),
          true
        );
        const item = JSON.parse(getDraggedPayload() ?? "{}") as { resource?: ResourceKey | null };
        const resources = moveEventResource(event.resources, item.resource, resource) ?? event.resources;
        place({ range, column, resources, x, y, key: event.key, valid });
        return valid;
      },
      fitsUnderPointer(column, minute) {
        const { columns, eventMap, getDraggedFromElsewhere } = paramsRef.current;
        const data = getDraggedFromElsewhere();
        const event = data ? eventMap.get(data.key) : undefined;
        if (!data || !event || event.allDay) return undefined;
        const { dayIndex } = columns[column];
        return placeEventRange(event.duration, data.grab ?? 0, false, dayIndex, minute, getOptions(), true).valid;
      },
      // the drag may enter the next day before it leaves this one
      hide(column) {
        if (stateRef.current?.column === column) setState(null);
      },
      drop(column, items) {
        const current = stateRef.current;
        if (current?.column !== column) return false;
        setState(null);
        if (!current.valid) return true;
        const { key, resources } = current;
        const { date, info: time } = changeOf(current.range);
        const info = resources ? { ...time, resources } : time;
        if (key === undefined) {
          paramsRef.current.onExternalDrop(date, info, items);
          return true;
        }
        const event = paramsRef.current.eventMap.get(key);
        // dropped where it started: nothing changes
        const isSameTime = event && days[0] && toDayMinutes(dateUtils, days[0], event.date) === current.range[0];
        if (isSameTime && shallowEqual(event.resources, resources)) return true;
        paramsRef.current.onEventChange(key, date, info);
        return true;
      },
    };
  }, [changeOf, dateUtils, days, getOptions, paramsRef, setState, stateRef]);

  return { state, actions, previewOf };
}
