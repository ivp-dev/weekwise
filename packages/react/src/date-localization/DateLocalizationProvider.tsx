import { useMemo, type PropsWithChildren } from "react";

import type { DateAdapter } from "@weekwise/core";

import DateLocalizationContext from "./DateLocalizationContext";

export type DateLocalizationProviderProps = PropsWithChildren<{
  /**
   * Date adapter: an instance (`new DateFnsAdapter("fr")`) or a class
   * with a no-argument constructor (`DateFnsAdapter`).
   */
  adapter: DateAdapter | (new () => DateAdapter);
}>;

export default function DateLocalizationProvider(props: DateLocalizationProviderProps) {
  const { adapter, children } = props;

  const contextValue = useMemo<DateAdapter>(
    () => (typeof adapter === "function" ? new adapter() : adapter),
    [adapter]
  );

  return (
    <DateLocalizationContext.Provider value={contextValue}>{children}</DateLocalizationContext.Provider>
  );
}
