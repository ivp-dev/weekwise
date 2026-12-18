import { useMemo, useState } from "react";

import { arrangeAllDayRow, cx, type CalendarDate } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useCalendarDateUtils, useMessages } from "../../date-localization";
import ChevronIcon from "../../icons/chevron";
import type { CSSVarStyle } from "../../utils/css";

import styles from "./DayWeekView.module.css";

/** Lanes the row shows until it is expanded; past them, each day counts the events it hides. */
export const ALL_DAY_COLLAPSED_LANES = 2;

export type AllDayRowProps = {
  /** The days of the view, in its columns. */
  days: CalendarDate[];
};

/**
 * The row of all-day events above the timeline of the day and week views: each event is one
 * bar across its days there. Past {@link ALL_DAY_COLLAPSED_LANES} lanes the row collapses, with
 * "+N more" under each day; its label expands it.
 */
export default function AllDayRow({ days }: AllDayRowProps) {
  const { eventMap, eventRenderer, view } = useCalendarContext();
  const dateUtils = useCalendarDateUtils();
  const messages = useMessages();
  const [expanded, setExpanded] = useState(false);

  const full = useMemo(
    () => arrangeAllDayRow(eventMap, dateUtils, days, Number.POSITIVE_INFINITY),
    [eventMap, dateUtils, days]
  );
  const laneCount = full.bars.reduce((count, bar) => Math.max(count, bar.lane + 1), 0);
  const collapsible = laneCount > ALL_DAY_COLLAPSED_LANES;
  const collapsed = collapsible && !expanded;
  const layout = useMemo(
    () => (collapsed ? arrangeAllDayRow(eventMap, dateUtils, days, ALL_DAY_COLLAPSED_LANES) : full),
    [collapsed, eventMap, dateUtils, days, full]
  );

  const lanes = collapsed ? ALL_DAY_COLLAPSED_LANES : Math.max(laneCount, 1);
  const hasHidden = layout.hidden.some((count) => count > 0);
  const rowStyle: CSSVarStyle = {
    gridTemplateRows: `repeat(${lanes}, var(--_ww-all-day-lane))${hasHidden ? " var(--_ww-all-day-more)" : ""}`,
  };

  return (
    <div className={styles.root__allDay} style={rowStyle} data-all-day-row="">
      <div className={styles.root__allDayLabel}>
        {collapsible ? (
          <button
            type="button"
            className={styles.root__allDayToggle}
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {messages.allDay}
            <ChevronIcon
              aria-hidden="true"
              className={cx(styles.root__allDayToggleIcon, { [styles.root__allDayToggleIcon_isExpanded]: expanded })}
            />
          </button>
        ) : (
          messages.allDay
        )}
      </div>
      {days.map((day, idx) => (
        <div
          key={dateUtils.toMillis(day)}
          className={styles.root__allDayCell}
          style={{ gridColumn: idx + 2 }}
          data-is-today={dateUtils.isToday(day) || undefined}
        />
      ))}
      {layout.bars.map((bar) => (
        <div
          key={bar.key}
          className={cx(styles.root__allDayEvent, {
            [styles.root__allDayEvent_continuesBefore]: !bar.isStart,
            [styles.root__allDayEvent_continuesAfter]: !bar.isEnd,
          })}
          style={{ gridColumn: `${bar.column + 2} / span ${bar.span}`, gridRow: bar.lane + 1 }}
          data-key={String(bar.key)}
          data-continues-before={bar.isStart ? undefined : ""}
          data-continues-after={bar.isEnd ? undefined : ""}
        >
          <span className={styles.root__allDayEventContent}>
            {eventRenderer.current?.(bar.value, view, { isStart: bar.isStart, isEnd: bar.isEnd, allDay: true })}
          </span>
        </div>
      ))}
      {collapsed &&
        layout.hidden.map((count, idx) =>
          count > 0 ? (
            <button
              // oxlint-disable-next-line react/no-array-index-key
              key={idx}
              type="button"
              className={styles.root__allDayMore}
              style={{ gridColumn: idx + 2, gridRow: lanes + 1 }}
              onClick={() => setExpanded(true)}
            >
              {messages.more(count)}
            </button>
          ) : null
        )}
    </div>
  );
}
