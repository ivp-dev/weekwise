import type { ReactNode } from "react";

/** A row of inputs above a demo. */
export function DemoControls({ children }: { children: ReactNode }) {
  return <div className="ww-demo-controls">{children}</div>;
}
