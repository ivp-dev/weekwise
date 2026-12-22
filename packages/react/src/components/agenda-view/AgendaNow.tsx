import { useCalendarDateUtils } from "../../date-localization";

import styles from "./AgendaView.module.css";

export interface AgendaNowProps {
  /** How far down the event it is, from 0 to 1. */
  progress: number;
}

/** The line of the current time over an event of today. */
export default function AgendaNow({ progress }: AgendaNowProps) {
  const dateUtils = useCalendarDateUtils();
  return (
    <span aria-hidden="true" className={styles.root__now} style={{ top: `${progress * 100}%` }}>
      <span className={styles.root__nowTime}>{dateUtils.format(dateUtils.getNow(), "timeShort")}</span>
    </span>
  );
}
