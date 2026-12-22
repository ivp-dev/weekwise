import { useMemo, useRef } from "react";
import type { HTMLAttributes } from "react";

import { cx, getAgendaDays } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useToday } from "../../hooks";

import AgendaDay from "./AgendaDay";
import useAgendaScroll from "./useAgendaScroll";

import styles from "./AgendaView.module.css";

export type AgendaViewProps = HTMLAttributes<HTMLDivElement> & {
  /** Lists the days without events too. */
  emptyDays?: boolean;
};

/**
 * The events of a month or a week as a list, day by day: the date, then the time and the card of
 * each event. An event of several days is in each of them. A date opens in the day view, else the week.
 */
export default function AgendaView(props: AgendaViewProps) {
  const { className, emptyDays = false, ...rootProps } = props;

  const { viewValue, eventMap, startWeek, shownDays } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  // listed anew at midnight: today is always there
  const today = useToday();

  const days = useMemo(
    () => getAgendaDays(dateUtils, eventMap, viewValue, startWeek, shownDays, { emptyDays }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies
    [dateUtils, emptyDays, eventMap, shownDays, startWeek, today, viewValue]
  );

  const rootRef = useRef<HTMLDivElement>(null);
  useAgendaScroll(rootRef, days);

  return (
    <div {...rootProps} ref={rootRef} className={cx(className, styles.root)} data-ww-scroll>
      {days.map((day) => (
        <AgendaDay key={dateUtils.toMillis(day.date)} day={day} />
      ))}
      {days.length === 0 && <p className={cx(styles.root__empty, styles.root__empty_period)}>{messages.noEvents}</p>}
    </div>
  );
}
