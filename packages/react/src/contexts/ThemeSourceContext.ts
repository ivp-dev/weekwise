import { createContext } from "react";
import type { RefObject } from "react";

import { isDevEnvironment } from "@weekwise/core";

/** The calendar's root element: portals copy its theme variables and font. */
const ThemeSourceContext = createContext<RefObject<HTMLElement | null> | null>(null);

if (isDevEnvironment) {
  ThemeSourceContext.displayName = "ThemeSourceContext";
}

export default ThemeSourceContext;
