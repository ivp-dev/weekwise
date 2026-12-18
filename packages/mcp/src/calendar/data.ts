/** What `show_calendar` hands to the calendar view: its result's `structuredContent`. */
export interface CalendarViewData {
  /** Shown above the calendar, e.g. "Pick a time for the design review". */
  title?: string;
  /** IANA time zone the calendar shows. */
  timeZone: string;
  locale: string;
  view: "day" | "week";
  /** Day to show, "YYYY-MM-DD"; the week view shows the week around it. */
  date: string;
  /** Minutes the times snap to when the user moves, resizes or draws them. */
  timeStep: number;
  /** Visible hours of the timeline. */
  hours: { from: number; to: number };
  /** Days of the week the user can pick: 0 = Sunday … 6 = Saturday. The others are shown disabled. */
  workingDays: number[];
  /**
   * Existing events: busy time, shown but not movable. Times are ISO 8601 with offset; an
   * all-day event runs from midnight to midnight and is shown in the row above the hours.
   */
  events: { id: string; title: string; start: string; end: string; allDay: boolean }[];
  /** Times the agent proposes; the user can pick, move or resize them, or draw another. */
  proposals: { id: string; start: string; end: string; label: string }[];
}

/**
 * Text of the message the view sends when the user confirms a time: the opening in the
 * user's language, then the exact times for the model.
 */
export function formatChoiceMessage(opening: string, choice: { start: string; end: string }, timeZone: string): string {
  return `${opening} (${choice.start} – ${choice.end}, ${timeZone}).`;
}
