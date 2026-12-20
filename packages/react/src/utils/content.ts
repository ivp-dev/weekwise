import type { ReactNode } from "react";

/** Whether content renders anything: not nothing, `false` or empty text. */
export function hasContent(content: ReactNode): boolean {
  return content !== undefined && content !== null && content !== false && content !== "";
}
