import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";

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

export default function Portal({ children, container }: PortalProps) {
  const hydrated = useIsHydrated();

  if (!hydrated) {
    return null;
  }

  return createPortal(children, container ?? document.body);
}
