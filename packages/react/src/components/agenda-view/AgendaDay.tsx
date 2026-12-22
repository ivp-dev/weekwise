import {
  AGENDA_START_ATTRIBUTE,
  cx,
  getAgendaNow,
  getDayLabel,
  type AgendaDay as AgendaDayData,
  type CalendarDate,
} from "@weekwise/core";

import { useCalendarDateUtils, useMessages } from "../../date-localization";
import useMinute from "../../hooks/useMinute";
import useOpenDay from "../../hooks/useOpenDay";

import AgendaEvent from "./AgendaEvent";

import styles from "./AgendaView.module.css";

export interface AgendaDayProps {
  day: AgendaDayData<unknown, CalendarDate>;
}

/** A day of the agenda: its date beside its events, with the line of the current time over today's. */
export default function AgendaDay({ day }: AgendaDayProps) {
  const { date, events, isToday, isPast, isStart } = day;
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const openDay = useOpenDay("agenda");
  const hasNow = useMinute(isToday) !== null;
  const now = isToday && hasNow ? getAgendaNow(dateUtils, events) : null;

  const word = isToday ? messages.today : dateUtils.weekDayShortName(dateUtils.getWeekDay(date));
  const heading = (
    <>
      <span className={styles.root__dayNumber}>{dateUtils.getMonthDay(date)}</span>{" "}
      <span className={styles.root__weekday}>{word}</span>
    </>
  );

  return (
    <section
      className={styles.root__day}
      data-is-today={isToday ? true : undefined}
      data-is-past={isPast ? true : undefined}
      {...(isStart && { [AGENDA_START_ATTRIBUTE]: "" })}
    >
      <h3 className={styles.root__date} aria-current={isToday ? "date" : undefined}>
        {openDay ? (
          <button
            type="button"
            className={cx(styles.root__dateLabel, styles.root__dateButton)}
            aria-label={getDayLabel(dateUtils, date, [word])}
            onClick={() => openDay(date)}
          >
            {heading}
          </button>
        ) : (
          <span className={styles.root__dateLabel}>{heading}</span>
        )}
      </h3>
      {events.length > 0 ? (
        <ul className={styles.root__events}>
          {events.map((event, idx) => (
            <AgendaEvent
              key={String(event.key)}
              event={event}
              dayIndex={day.index}
              order={idx}
              nowProgress={now?.index === idx ? now.progress : undefined}
            />
          ))}
        </ul>
      ) : (
        <p className={styles.root__empty}>{messages.noEvents}</p>
      )}
    </section>
  );
}
