import type { DatePickerLevel } from "@weekwise/core";
import { getDatePickerLabels } from "@weekwise/core";

import { useMessages } from "../../date-localization";
import ChevronIcon from "../../icons/chevron";

import styles from "./DatePicker.module.css";

export type DatePickerHeaderProps = {
  level: DatePickerLevel;
  title: string;
  canZoomOut: boolean;
  onShift: (direction: -1 | 1) => void;
  onZoomOut: () => void;
};

/** The picker's arrows, a page back and forward, around its title, which zooms out. */
export default function DatePickerHeader({ level, title, canZoomOut, onShift, onZoomOut }: DatePickerHeaderProps) {
  const labels = getDatePickerLabels(useMessages(), level);

  return (
    <div className={styles.root__header}>
      <button type="button" aria-label={labels.previous} className={styles.root__nav} onClick={() => onShift(-1)}>
        <ChevronIcon aria-hidden="true" className={styles.root__navBackward} />
      </button>
      <button
        type="button"
        aria-live="polite"
        // not `disabled`: a disabled button drops the focus it has
        aria-disabled={canZoomOut ? undefined : true}
        aria-label={labels.zoomOut ? `${title}, ${labels.zoomOut}` : undefined}
        className={styles.root__title}
        onClick={onZoomOut}
      >
        <span>{title}</span>
        {canZoomOut && <ChevronIcon aria-hidden="true" className={styles.root__titleIcon} />}
      </button>
      <button type="button" aria-label={labels.next} className={styles.root__nav} onClick={() => onShift(1)}>
        <ChevronIcon aria-hidden="true" className={styles.root__navForward} />
      </button>
    </div>
  );
}
