import { useEffect } from "react";

/** Cursors set on the whole page while a gesture runs: see the `ww-cursor-*` classes in Calendar.module.css. */
export type DocumentCursor = "grabbing" | "not-allowed" | "ew-resize" | "ns-resize";

/**
 * Shows `cursor` over the whole page, the calendar, its overlays and outside it, until it is
 * `null` or the component unmounts. The page's elements keep their own cursors otherwise.
 */
export default function useDocumentCursor(cursor: DocumentCursor | null) {
  useEffect(() => {
    if (!cursor) return undefined;

    const className = `ww-cursor-${cursor}`;
    const root = document.documentElement;
    root.classList.add(className);
    return () => root.classList.remove(className);
  }, [cursor]);
}
