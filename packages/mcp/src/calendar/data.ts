/** What `show_calendar` hands to the calendar view: its result's `structuredContent`. */
export interface CalendarViewData {
  /** Shown above the calendar, e.g. "Pick a time for the design review". */
  title?: string;
  /** IANA time zone the calendar shows. */
  timeZone: string;
  locale: string;
  /**
   * What the user picks: a time on the hours, or whole days (e.g. for an offsite), as bars in
   * the row above the hours and in the month; "none" to look at the events only.
   */
  pick: "time" | "days" | "none";
  /** The view first shown; the month only when no time is picked, the agenda when nothing is. */
  view: "day" | "week" | "month" | "agenda";
  /** Days in a row the week view shows, from `date`; a whole week without it. */
  days?: number;
  /** Days of the week left out: 0 = Sunday … 6 = Saturday. */
  hiddenDays?: number[];
  /** People and rooms whose events the day view shows side by side, a column each. */
  people?: string[];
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
   * all-day event runs from midnight to midnight and is shown in the row above the hours. A
   * recurring one is its first occurrence with `rrule`, the RRULE of iCalendar, and `exclude`,
   * the starts of its cancelled occurrences.
   */
  events: {
    id: string;
    title: string;
    start: string;
    end: string;
    allDay: boolean;
    rrule?: string;
    exclude?: string[];
    /** Whose event it is, of `people`; everyone's without it. */
    who?: string[];
  }[];
  /**
   * Times the agent proposes, or days when `pick` is "days" (from midnight to midnight); the
   * user can pick, move or resize them, or draw another.
   */
  proposals: { id: string; start: string; end: string; label: string }[];
}

/**
 * Text of the message the view sends when the user confirms a time: the opening in the
 * user's language, then the exact times for the model.
 */
export function formatChoiceMessage(opening: string, choice: { start: string; end: string }, timeZone: string): string {
  return `${opening} (${choice.start} – ${choice.end}, ${timeZone}).`;
}

/**
 * Text of the message the view sends when the user confirms days: the opening in the user's
 * language, then the days for the model as it passes them, "YYYY-MM-DD" with the end exclusive.
 */
export function formatDaysChoiceMessage(
  opening: string,
  choice: { start: string; end: string; days: number },
  timeZone: string
): string {
  const days = choice.days === 1 ? "1 day" : `${choice.days} days`;
  return `${opening} (all day: ${choice.start} – ${choice.end}, the end exclusive; ${days}, ${timeZone}).`;
}
