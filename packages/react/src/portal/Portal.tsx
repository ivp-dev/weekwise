import { useContext, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties, ReactNode } from "react";

import { THEME_PROPERTIES } from "@weekwise/core";

import ThemeSourceContext from "../contexts/ThemeSourceContext";

export type PortalProps = {
  children?: ReactNode;
  container?: Element | DocumentFragment | null;
};

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * True only after hydration. During SSR and the hydrating render it is false,
 * so client-only output (portals) matches the server HTML.
 */
export function useIsHydrated() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}

/** The theme variables and font of `source`, for content rendered outside it. */
function readTheme(source: Element | null | undefined): CSSProperties {
  const theme: Record<string, string> = { display: "contents" };
  if (!source) {
    return theme;
  }

  const computed = getComputedStyle(source);
  for (const name of THEME_PROPERTIES) {
    const value = computed.getPropertyValue(name).trim();
    if (value) {
      // a custom property keeps its name; a CSS property is camelCased, as React wants it
      theme[name.startsWith("--") ? name : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] =
        value;
    }
  }
  return theme;
}

/**
 * Renders into `container`, or into `document.body`. Content in the body does not
 * inherit the calendar's theme variables and font, so a `display: contents` wrapper
 * carries copies of them.
 */
export default function Portal({ children, container }: PortalProps) {
  const hydrated = useIsHydrated();
  const themeSource = useContext(ThemeSourceContext);

  if (!hydrated) {
    return null;
  }

  if (container) {
    return createPortal(children, container);
  }

  return createPortal(<div style={readTheme(themeSource?.current)}>{children}</div>, document.body);
}
