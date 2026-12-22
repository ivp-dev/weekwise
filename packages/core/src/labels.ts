/**
 * Accessible names shared by the UI packages. The name of a button holds the text on it, so that a
 * user of voice control can say what they see (WCAG 2.5.3, "Label in Name").
 */
import type { DateAdapter } from "./DateAdapter";

/** Of a button that opens a day: what it shows, such as "15 Wed", then the whole date. */
export function getDayLabel<TDate>(
  dateUtils: DateAdapter<TDate>,
  day: TDate,
  /** The words beside the day's number: the day of the week, "Today". */
  words: readonly (string | false)[]
): string {
  const shown = [dateUtils.getMonthDay(day), ...words.filter(Boolean)].join(" ");
  return `${shown}, ${dateUtils.format(day, "dateLong")}`;
}
