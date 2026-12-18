import type { DateAdapter } from "./DateAdapter";
import type { EventData, EventKey } from "./calendar";
import { addMinutesFromStart } from "./internal";

/**
 * The type of an event dragged out of a calendar, for drop targets of the page that share its
 * drag and drop store (`dragAndDrop`): the event as {@link WeekwiseEventDragData} JSON.
 */
export const WEEKWISE_EVENT_TYPE = "application/x-weekwise-event";

/** What an event dragged out of a calendar carries as {@link WEEKWISE_EVENT_TYPE}. */
export interface WeekwiseEventDragData {
  key: EventKey;
  /** Start, in milliseconds since the epoch. */
  start: number;
  /** End, in milliseconds since the epoch. */
  end: number;
  allDay: boolean;
}

/** The {@link WEEKWISE_EVENT_TYPE} JSON of an event. */
export function getEventDragData<TDate>(dateUtils: DateAdapter<TDate>, event: EventData<unknown, TDate>): string {
  const data: WeekwiseEventDragData = {
    key: event.key,
    start: dateUtils.toMillis(event.date),
    end: dateUtils.toMillis(addMinutesFromStart(dateUtils, event.date, event.duration)),
    allDay: event.allDay,
  };
  return JSON.stringify(data);
}

/**
 * A drag type of one calendar's own events, which only that calendar moves: calendars that share
 * a drag and drop store take each other's events as drops from elsewhere, by
 * {@link WEEKWISE_EVENT_TYPE}. Random rather than counted, so calendars stay apart even when the
 * page bundles two copies of this package.
 */
export function createEventDragType(): string {
  // crypto.randomUUID needs a secure context: a calendar served over plain http has none
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `application/x-weekwise-calendar-${id}`;
}
