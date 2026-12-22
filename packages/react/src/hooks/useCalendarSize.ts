import { useState, type RefObject } from "react";

import { watchCalendarSize, type CalendarSize, type IsOwnPart } from "@weekwise/core";

import useEventCallback from "./useEventCallback";
import useLayoutWatcher from "./useLayoutWatcher";

/**
 * Layout for the width of `ref`'s element that is the calendar's own, kept up to date as it is
 * resized: its width less the page's columns in it (children not `isOwn`, see `getCalendarWidth`),
 * which may come and go, and change their width with their content (another language, say).
 * `regular` on the server and until the element is measured.
 */
export default function useCalendarSize(ref: RefObject<HTMLElement | null>, isOwn: IsOwnPart): CalendarSize {
  const [size, setSize] = useState<CalendarSize>("regular");
  const isOwnLatest = useEventCallback(isOwn);

  useLayoutWatcher(ref, (element, schedule) => watchCalendarSize(element, isOwnLatest, setSize, schedule));

  return size;
}
