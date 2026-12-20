import type { CalendarDate } from "@weekwise/core";
import { useMemo } from "react";

import {
  getExternalDropRange,
  isMultiDayRange,
  placeEventRange,
  toDayMinutes,
  type EventChangeInfo,
  type EventKey,
  type EventMap,
  type WeekwiseEventDragData,
} from "@weekwise/core";
import type { Coordinates, DropItem, IDragTypes } from "@weekwise/dnd";

import useCurrentRef from "./useCurrentRef";
import useStateRef from "./useStateRef";
import useTimelinePlacement, { type TimelinePlacementParams } from "./useTimelinePlacement";

/** Where a drag over the timeline would land: its range in wall-clock minutes from the first visible day. */
export interface TimelineDropState {
  range: [number, number];
  /** The day under the pointer, whose drop target shows it. */
  dayIndex: number;
  /** Pointer position, for the time preview. */
  x: number;
  y: number;
  /** The calendar's own event moved across midnight; none for a drag from elsewhere. */
  key?: EventKey;
  /** Whether it can land there: a moved event is drawn, blocked, where it cannot. */
  valid: boolean;
  /** The types of a drag from elsewhere: what `renderExternalDrop` draws it by. */
  types?: IDragTypes;
}

export interface TimelineDropActions {
  /**
   * Shows where a drag from elsewhere would land, the pointer at `minute` (timeline minutes) of
   * day `dayIndex`; whether it can land there.
   */
  showExternal: (dayIndex: number, point: Coordinates, minute: number, types: IDragTypes) => boolean;
  /**
   * Shows where the calendar's own event across midnight would move, the pointer at `minute` of
   * day `dayIndex`; whether it can go there, `undefined` when the drag is not such an event.
   */
  showMove: (dayIndex: number, point: Coordinates, minute: number) => boolean | undefined;
  /**
   * Whether the calendar's own event within one day, drawn under the pointer at `minute` of day
   * `dayIndex`, lies all in that day's time frame; `undefined` when the drag is not such an event.
   * Read from the pointer, not from the drag overlay, which is placed after the move.
   */
  fitsUnderPointer: (dayIndex: number, minute: number) => boolean | undefined;
  /** The drag left day `dayIndex`: what that day showed goes. */
  hide: (dayIndex: number) => void;
  /** Applies the drop on day `dayIndex` where it was shown; whether that day showed one. */
  drop: (dayIndex: number, items: DropItem[]) => boolean;
}

interface UseTimelineDropParams extends TimelinePlacementParams {
  eventMap: EventMap<unknown, CalendarDate>;
  externalDropDuration: number;
  /** The event the drag carries as `WEEKWISE_EVENT_TYPE`: another calendar's, or this one's. */
  getDraggedFromElsewhere: () => WeekwiseEventDragData | null;
  onEventChange: (key: EventKey, date: CalendarDate, info: EventChangeInfo) => void;
  onExternalDrop: (date: CalendarDate, info: EventChangeInfo, items: DropItem[]) => void;
}

/**
 * Drags over the timeline that land as a whole range, drawn in every day it reaches: a drop from
 * elsewhere, placed as a moved event would be (see `getExternalDropRange`), and the calendar's own
 * event across midnight, which keeps its days wherever its grabbed point is (see
 * `placeEventRange`). The view draws them from {@link TimelineDropState}; the day under the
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
        current?.dayIndex === next.dayIndex &&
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
      showExternal(dayIndex, { x, y }, minute, types) {
        const { externalDropDuration, getDraggedFromElsewhere } = paramsRef.current;
        const range = getExternalDropRange(
          dateUtils,
          getDraggedFromElsewhere(),
          externalDropDuration,
          dayIndex,
          minute,
          getOptions()
        );
        if (!range) {
          if (stateRef.current?.dayIndex === dayIndex) setState(null);
          return false;
        }
        place({ range, dayIndex, x, y, valid: true, types });
        return true;
      },
      showMove(dayIndex, { x, y }, minute) {
        const { eventMap, getDraggedFromElsewhere } = paramsRef.current;
        const data = getDraggedFromElsewhere();
        const event = data ? eventMap.get(data.key) : undefined;
        if (!data || !event || event.allDay) return undefined;
        const from = toDayMinutes(dateUtils, event.date, event.date);
        if (!isMultiDayRange([from, from + event.duration])) return undefined;
        const { range, valid } = placeEventRange(event.duration, data.grab ?? 0, true, dayIndex, minute, getOptions());
        place({ range, dayIndex, x, y, key: event.key, valid });
        return valid;
      },
      fitsUnderPointer(dayIndex, minute) {
        const { eventMap, getDraggedFromElsewhere } = paramsRef.current;
        const data = getDraggedFromElsewhere();
        const event = data ? eventMap.get(data.key) : undefined;
        if (!data || !event || event.allDay) return undefined;
        return placeEventRange(event.duration, data.grab ?? 0, false, dayIndex, minute, getOptions(), true).valid;
      },
      // the drag may enter the next day before it leaves this one
      hide(dayIndex) {
        if (stateRef.current?.dayIndex === dayIndex) setState(null);
      },
      drop(dayIndex, items) {
        const current = stateRef.current;
        if (current?.dayIndex !== dayIndex) return false;
        setState(null);
        if (!current.valid) return true;
        const { date, info } = changeOf(current.range);
        const { key } = current;
        if (key === undefined) {
          paramsRef.current.onExternalDrop(date, info, items);
          return true;
        }
        const event = paramsRef.current.eventMap.get(key);
        // dropped where it started: nothing changes
        if (event && days[0] && toDayMinutes(dateUtils, days[0], event.date) === current.range[0]) return true;
        paramsRef.current.onEventChange(key, date, info);
        return true;
      },
    };
  }, [changeOf, dateUtils, days, getOptions, paramsRef, setState, stateRef]);

  return { state, actions, previewOf };
}
