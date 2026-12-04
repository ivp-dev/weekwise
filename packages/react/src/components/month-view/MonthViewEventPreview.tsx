import type { ReactNode } from "react";

import { cx, type CalendarDate, type MonthBar } from "@weekwise/core";

import { cssVariables } from "./MonthView.utils";

import styles from "./MonthView.module.css";

export type MonthViewEventPreviewProps = {
  /** A bar of the event's new range. */
  bar: MonthBar<unknown, CalendarDate>;
  children?: ReactNode;
};

/** An event while it is resized: one bar per week its new range covers. */
export default function MonthViewEventPreview({ bar, children }: MonthViewEventPreviewProps) {
  return (
    <div
      aria-hidden="true"
      data-key={String(bar.key)}
      data-continues-before={bar.isStart ? undefined : ""}
      data-continues-after={bar.isEnd ? undefined : ""}
      className={cx(styles.root__event, styles.root__event_isResizing, {
        [styles.root__event_span]: bar.span > 1 || !bar.isStart || !bar.isEnd,
        [styles.root__event_continuesBefore]: !bar.isStart,
        [styles.root__event_continuesAfter]: !bar.isEnd,
      })}
      style={cssVariables({ "--ww-column": bar.column + 1, "--ww-span": bar.span, "--ww-row": bar.lane + 2 })}
    >
      {children}
    </div>
  );
}
