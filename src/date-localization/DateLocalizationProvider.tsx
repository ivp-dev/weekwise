import { useMemo } from "react";

import type { DateLocalizationProviderProps } from "./DateLocalizationAdapter.types";
import DateLocalizationContext from "./DateLocalizationContext";

export default function DateLocalizationProvider(props: DateLocalizationProviderProps) {
  const { adapter: DateLocalizationAdapter, children } = props;

  const contextValue = useMemo(() => {
    return new DateLocalizationAdapter();
  }, [DateLocalizationAdapter]);

  return (
    <DateLocalizationContext.Provider value={contextValue}>{children}</DateLocalizationContext.Provider>
  );
}
