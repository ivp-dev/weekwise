import {
  EVENT_SLOT_ATTRIBUTE,
  formatAgendaTime,
  getAgendaNotes,
  getAgendaSlot,
  type AgendaEvent as AgendaEventData,
  type CalendarDate,
} from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../../date-localization";
import useEventShortcuts from "../../hooks/useEventShortcuts";

import AgendaNow from "./AgendaNow";

import styles from "./AgendaView.module.css";

export interface AgendaEventProps {
  event: AgendaEventData<unknown, CalendarDate>;
  /** Index of the day in the period. */
  dayIndex: number;
  /** Place of the event in the day. */
  order: number;
  /** How far down the event the line of the current time is, from 0 to 1, when it is in it. */
  nowProgress?: number;
}

/** An event in one of its days: its time, the card `renderEvent` gave and what the agenda adds to it. */
export default function AgendaEvent({ event, dayIndex, order, nowProgress }: AgendaEventProps) {
  const { view, eventRenderer, focusedEventKey } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const shortcuts = useEventShortcuts(event.key);

  const { isStart, isEnd, allDay, occurrence } = event;
  const notes = getAgendaNotes(event, messages);

  return (
    <li className={styles.root__item}>
      <div
        role="button"
        tabIndex={0}
        className={styles.root__event}
        data-key={String(event.key)}
        data-focused={focusedEventKey === String(event.key) ? "" : undefined}
        data-all-day={allDay ? "" : undefined}
        {...{ [EVENT_SLOT_ATTRIBUTE]: getAgendaSlot(dayIndex, order) }}
        onDoubleClick={shortcuts.onDoubleClick}
        onKeyDown={shortcuts.onKeyDown}
      >
        {/* first: under the text of the event */}
        {nowProgress !== undefined && <AgendaNow progress={nowProgress} />}
        <span className={styles.root__time}>{formatAgendaTime(dateUtils, event, messages)}</span>
        <div className={styles.root__content}>
          {eventRenderer.current?.(event.value, view, { isStart, isEnd, allDay, occurrence })}
          {notes.length > 0 && <span className={styles.root__note}>{notes.join(", ")}</span>}
        </div>
      </div>
    </li>
  );
}
