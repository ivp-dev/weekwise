import { createPortal } from "react-dom";
import type { ReactNode } from "react";

export type PortalProps = {
  children?: ReactNode;
  container?: Element | DocumentFragment | null;
};

export default function Portal({ children, container }: PortalProps) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(children, container ?? document.body);
}