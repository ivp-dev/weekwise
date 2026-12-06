import DatePickerGrid from "./DatePickerGrid";
import DatePickerHeader from "./DatePickerHeader";
import useDatePicker, { type UseDatePickerParams } from "./useDatePicker";
import styles from "./DatePicker.module.css";

export type DatePickerProps = UseDatePickerParams;

/**
 * The picker in the date navigator's popover: days, months or years, as the calendar's view.
 * Its title zooms out; a pick above the view's level zooms back in, at it commits.
 */
export default function DatePicker(props: DatePickerProps) {
  const { model, focusedCellRef, pick, shift, zoomOut, handleKeyDown, handleGridKeyDown } = useDatePicker(props);

  return (
    <div className={styles.root} onKeyDown={handleKeyDown}>
      <DatePickerHeader
        level={model.level}
        title={model.title}
        canZoomOut={model.canZoomOut}
        onShift={shift}
        onZoomOut={zoomOut}
      />
      <DatePickerGrid model={model} focusedCellRef={focusedCellRef} onPick={pick} onKeyDown={handleGridKeyDown} />
    </div>
  );
}
