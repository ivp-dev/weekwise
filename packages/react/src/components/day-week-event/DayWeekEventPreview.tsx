import type { ReactNode } from "react";

import { cx, type EventSegment } from "@weekwise/core";

import styles from "./DayWeekEvent.module.css";

export type DayWeekEventPreviewProps = {
  /** The day's part of the event's new range. */
  part: EventSegment;
  /** Length of the timeline in minutes: the part is placed in percent of it. */
  timelineMinutes: number;
  /** Where the event cannot go: drawn, marked as blocked. */
  blocked?: boolean;
  /** The page's classes for the event. */
  className?: string;
  children?: ReactNode;
};

/** An event while it is resized or moved: one per day its new range covers, across the full width. */
export default function DayWeekEventPreview({
  part,
  timelineMinutes,
  blocked,
  className,
  children,
}: DayWeekEventPreviewProps) {
  const percent = (minutes: number) => `${(minutes / timelineMinutes) * 100}%`;
  return (
    <div
      aria-hidden="true"
      className={cx(className, styles.root, styles.root_isResizing, styles.root_isPreview, {
        [styles.root_isBlocked]: blocked,
      })}
      data-continues-before={part.isStart ? undefined : ""}
      data-continues-after={part.isEnd ? undefined : ""}
      style={{ top: percent(part.start), height: percent(part.duration), left: 0, width: "100%" }}
    >
      <div className={styles.root__container}>{children}</div>
    </div>
  );
}
