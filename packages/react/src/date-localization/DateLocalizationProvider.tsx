import { useMemo, type PropsWithChildren } from "react";

import { resolveMessages } from "@weekwise/core";
import type { CalendarMessages, DateAdapter } from "@weekwise/core";

import DateLocalizationContext from "./DateLocalizationContext";
import MessagesContext from "./MessagesContext";

export type DateLocalizationProviderProps = PropsWithChildren<{
  /**
   * Date adapter: an instance (`new DateFnsAdapter({ locale: ru })`) or a class
   * with a no-argument constructor (`DateFnsAdapter`). Its `locale` also selects
   * the interface language, so switching the adapter switches the whole calendar.
   */
  adapter: DateAdapter | (new () => DateAdapter);
  /**
   * Interface strings on top of the built-in translation for the adapter's locale:
   * a few words to change, or every string for a language without a translation.
   */
  messages?: Partial<CalendarMessages>;
}>;

export default function DateLocalizationProvider(props: DateLocalizationProviderProps) {
  const { adapter, messages, children } = props;

  const dateUtils = useMemo<DateAdapter>(
    () => (typeof adapter === "function" ? new adapter() : adapter),
    [adapter]
  );

  const resolvedMessages = useMemo(
    () => resolveMessages(dateUtils.locale, messages),
    [dateUtils.locale, messages]
  );

  return (
    <DateLocalizationContext.Provider value={dateUtils}>
      <MessagesContext.Provider value={resolvedMessages}>{children}</MessagesContext.Provider>
    </DateLocalizationContext.Provider>
  );
}
