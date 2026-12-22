import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { formatNowOffset, getHiddenEvents, getRevealScrollTop } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../../date-localization";
import { useEventCallback, useGlobalListeners, useLinkedScroll, useResizeObserver } from "../../hooks";
import ChevronIcon from "../../icons/chevron";

import type { MeasuredEventData } from "./DayWeekView";
import styles from "./DayWeekView.module.css";

export type HiddenEventsProps = {
  /** The scrolled timeline. */
  scrollerRef: RefObject<HTMLDivElement | null>;
  /** Events of each day column. */
  columns: readonly MeasuredEventData[][];
  hourHeight: number;
};

type ScrollState = { top: number; height: number };

/**
 * Buttons at the top and bottom of each day column of a scrolled timeline, to the events
 * above or below what is in view.
 */
export default function HiddenEvents({ scrollerRef, columns, hourHeight }: HiddenEventsProps) {
  const { hourMin, hideMinMaxTime, size, resourceOrder } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();
  const [scroll, setScroll] = useState<ScrollState | null>(null);
  const pxPerMinute = hourHeight / 60;

  const measure = useEventCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const next = { top: scroller.scrollTop, height: scroller.clientHeight };
    setScroll((prev) => (prev?.top === next.top && prev.height === next.height ? prev : next));
  });

  const resizeObserver = useResizeObserver(measure);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return undefined;
    measure();
    addGlobalListener(scroller, "scroll", measure, { passive: true });
    resizeObserver?.observe(scroller);
    return () => {
      removeGlobalListener(scroller, "scroll", measure);
      resizeObserver?.unobserve(scroller);
    };
  }, [addGlobalListener, measure, removeGlobalListener, resizeObserver, scrollerRef]);

  // the timeline's height changes with the rows: what is out of view changes too
  useEffect(measure, [measure, hourHeight, columns]);

  const hidden = useMemo(
    () =>
      // no layout to measure (jsdom, the server)
      scroll && scroll.height > 0
        ? columns.map((events) => getHiddenEvents(events, pxPerMinute, scroll.top, scroll.height))
        : null,
    [columns, pxPerMinute, scroll]
  );

  // drawn once the timeline is measured: only then with it
  const layerRef = useRef<HTMLDivElement>(null);
  useLinkedScroll(resourceOrder !== undefined && hidden !== null, scrollerRef, layerRef);

  if (!hidden || !scroll) return null;

  const reveal = (event: MeasuredEventData) =>
    scrollerRef.current?.scrollTo({
      top: getRevealScrollTop(event, pxPerMinute, scroll.top, scroll.height),
      behavior: "smooth",
    });

  const renderButton = (events: MeasuredEventData[], direction: "above" | "below") => {
    const [nearest] = events;
    if (!nearest) return null;
    const count = direction === "above" ? messages.earlier(events.length) : messages.later(events.length);
    // a narrow column has room for a count only
    const time =
      events.length === 1 && size !== "narrow"
        ? formatNowOffset(dateUtils, nearest.start, { hourMin, hideMinMaxTime })
        : null;
    return (
      <button
        type="button"
        className={styles.root__hiddenEvents}
        data-direction={direction}
        aria-label={time ? `${count}, ${time}` : count}
        onClick={() => reveal(nearest)}
      >
        <ChevronIcon aria-hidden="true" className={styles.root__hiddenEventsIcon} />
        {time ?? events.length}
      </button>
    );
  };

  return (
    <div ref={layerRef} className={styles.root__hiddenEventsLayer}>
      <div />
      {hidden.map(({ above, below }, idx) => (
        // a column of the grid, by its place: the columns never reorder
        // oxlint-disable-next-line react/no-array-index-key
        <div key={idx} className={styles.root__hiddenEventsColumn}>
          {renderButton(above, "above")}
          {renderButton(below, "below")}
        </div>
      ))}
    </div>
  );
}
