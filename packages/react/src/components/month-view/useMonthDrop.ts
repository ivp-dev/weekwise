import type { CalendarDate, EventKey } from "@weekwise/core";
import { useMemo } from "react";

import { getExternalDayDrop, monthMoveDrop } from "@weekwise/core";
import type { IDragTypes } from "@weekwise/dnd";

import { useCurrentRef, useStateRef } from "../../hooks";
import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";

import type { MonthViewDragItem } from "./MonthViewEvent";
import type { MonthPlacement } from "./useMonthPlacement";

/** A drag over a day of the month: the view draws it there, across every day it would cover. */
export interface MonthDropState {
  /** The day under the pointer, whose drop target shows it. */
  date: CalendarDate;
  /** Whether it can land there: where it cannot, it is drawn blocked. */
  valid: boolean;
  /** The calendar's own event moved, and the day it was grabbed by; none for a drag from elsewhere. */
  move?: { key: EventKey; grabbed: CalendarDate };
  /** The types of a drag from elsewhere: what `renderExternalDrop` draws it by. */
  types?: IDragTypes;
}

export interface MonthDropActions {
  /**
   * Shows where the calendar's own event would move on `date`; whether it can go there, `undefined`
   * when the drag carries no event of the calendar.
   */
  showMove: (date: CalendarDate) => boolean | undefined;
  /** Shows where a drag from elsewhere would land on `date`; whether it can land there. */
  showExternal: (date: CalendarDate, types: IDragTypes) => boolean;
  /** The drag left the day `date`: what that day showed goes. */
  hide: (date: CalendarDate) => void;
}

/**
 * Drags over the days of the month, the calendar's own event moved as a drop from elsewhere: each
 * is drawn whole where it would land, in every day and week it covers, blocked where it cannot
 * go. The day under the pointer owns it.
 */
export default function useMonthDrop(placement: MonthPlacement) {
  const { eventMap, getDraggedPayload, getDraggedFromElsewhere } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const [state, setState, stateRef] = useStateRef<MonthDropState | null>(null);
  const paramsRef = useCurrentRef({ eventMap, getDraggedPayload, getDraggedFromElsewhere, placement });

  const actions = useMemo<MonthDropActions>(() => {
    const sameDay = (a: CalendarDate | undefined, b: CalendarDate | undefined) =>
      a !== undefined && b !== undefined && dateUtils.toMillis(a) === dateUtils.toMillis(b);
    /** Keeps the state unless it changes: every move of the pointer asks again. */
    const place = (next: MonthDropState | null) => {
      const current = stateRef.current;
      const same =
        current === next ||
        (current !== null &&
          next !== null &&
          sameDay(current.date, next.date) &&
          current.valid === next.valid &&
          current.types === next.types &&
          current.move?.key === next.move?.key &&
          sameDay(current.move?.grabbed, next.move?.grabbed));
      if (!same) setState(next);
    };

    return {
      showMove(date) {
        const { eventMap, getDraggedPayload, placement } = paramsRef.current;
        const payload = getDraggedPayload();
        const item = payload ? (JSON.parse(payload) as MonthViewDragItem) : null;
        const event = item ? eventMap.get(item.key) : undefined;
        if (!item || !event) return undefined;
        const grabbed = dateUtils.fromMillis(item.day ?? item.date);
        const drop = monthMoveDrop(dateUtils, event, grabbed, date);
        const valid = placement.canStartOn(date) && (!drop || placement.fits(drop.date, drop.info, event));
        // over the day it was grabbed by it stays: the event itself shows it (`moved` is none there)
        place({ date, valid, move: { key: event.key, grabbed } });
        return valid;
      },
      showExternal(date, types) {
        const { getDraggedFromElsewhere, placement } = paramsRef.current;
        // an event of another calendar lands on every day it covers
        const drop = getExternalDayDrop(dateUtils, getDraggedFromElsewhere());
        const valid = placement.canStartOn(date) && placement.fits(date, drop);
        place({ date, valid, types });
        return valid;
      },
      // the drag may enter the next day before it leaves this one
      hide(date) {
        if (sameDay(stateRef.current?.date, date)) setState(null);
      },
    };
  }, [dateUtils, paramsRef, setState, stateRef]);

  return { state, actions };
}
