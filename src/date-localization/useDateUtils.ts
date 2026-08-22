import { useContext } from "react";

import DateLocalizationContext from "./DateLocalizationContext";

export default function useDateUtils() {
  const context = useContext(DateLocalizationContext);

  if (!context) {
    throw new Error("DateLocalizationContext is required");
  }

  return context;
}
