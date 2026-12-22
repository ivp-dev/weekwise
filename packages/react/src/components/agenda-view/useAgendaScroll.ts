import type { RefObject } from "react";

import { AgendaScroller, type AgendaDay, type CalendarDate } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils } from "../../date-localization";
import { useIsomorphicLayoutEffect } from "../../hooks";
import useRefWithInit from "../../hooks/useRefWithInit";

/** Opens the agenda at today, in each period and by the "Today" button (see `AgendaScroller`). */
export default function useAgendaScroll(
  rootRef: RefObject<HTMLElement | null>,
  days: readonly AgendaDay<unknown, CalendarDate>[]
): void {
  const { viewValue, selectedDate, size } = useCalendarContext();
  const viewTime = useCalendarDateUtils().toMillis(viewValue);
  const scrollerRef = useRefWithInit(() => new AgendaScroller());

  // `days` and `size`: the days above may be others, or of another height
  useIsomorphicLayoutEffect(() => {
    // "Today" gives another day selected, the same as it may be: the list goes back to it
    if (rootRef.current) scrollerRef.current.update(rootRef.current, [viewTime, selectedDate]);
  }, [days, rootRef, scrollerRef, selectedDate, size, viewTime]);
}
