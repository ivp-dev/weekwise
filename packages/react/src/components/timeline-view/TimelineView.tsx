import DayWeekView from "../day-week-view";

/**
 * The day and the week view: one component for both, so that it stays mounted when the user
 * switches between them. It takes no options: their time step is read by the calendar and
 * reaches the timeline through the calendar context.
 */
export default function TimelineView() {
  return <DayWeekView />;
}
