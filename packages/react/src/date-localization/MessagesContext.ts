import { createContext } from "react";

import { isDevEnvironment } from "@weekwise/core";

import type { CalendarMessages } from "@weekwise/core";

/** Interface strings, resolved by {@link DateLocalizationProvider} from the adapter's locale. */
const MessagesContext = createContext<CalendarMessages | undefined>(undefined);

if (isDevEnvironment) {
  MessagesContext.displayName = "MessagesContext";
}

export default MessagesContext;
