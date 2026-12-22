import { getViewName, type CalendarView } from "@weekwise/core";

import { useCalendarContext } from "../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../date-localization";

/** Names the views as the toolbar shows them: "Day", "Week" or, for a few days in its place, "3 days". */
export default function useViewName() {
  const { shownDays } = useCalendarContext();
  const { locale } = useCalendarDateUtils();
  const messages = useMessages();

  return (view: CalendarView) => getViewName(locale, messages, view, shownDays);
}
