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
  /** Visible hours of the timeline. */
  hours: { from: number; to: number };
  /** Existing events: busy time, shown but not movable. Times are ISO 8601 with offset. */
  events: { id: string; title: string; start: string; end: string }[];
  /** Times the agent proposes; the user can pick, move or resize them, or draw another. */
  proposals: { id: string; start: string; end: string; label: string }[];
}

/** Text of the message the view sends when the user confirms a time. */
export function formatChoiceMessage(choice: { label: string; start: string; end: string }, timeZone: string): string {
  return `I choose ${choice.label} (${choice.start} – ${choice.end}, ${timeZone}).`;
}
