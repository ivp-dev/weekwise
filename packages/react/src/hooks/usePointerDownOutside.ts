import { useEffect } from "react";

import useEventCallback from "./useEventCallback";
import useGlobalListeners from "./useGlobalListeners";

/**
 * Calls `onOutside` while `active` when a press lands outside every element `getInside` returns,
 * as a popover closes. Listens in the capture phase: a press that an element below stops (an
 * event's or the timeline's own gesture) still counts.
 */
export default function usePointerDownOutside(
  active: boolean,
  getInside: () => readonly unknown[],
  onOutside: (event: PointerEvent) => void
) {
  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();
  const handlePointerDown = useEventCallback((event: PointerEvent) => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    const inside = getInside().some((element) => element instanceof Node && element.contains(target));
    if (!inside) onOutside(event);
  });

  useEffect(() => {
    if (!active) return undefined;
    addGlobalListener(document, "pointerdown", handlePointerDown, true);
    return () => removeGlobalListener(document, "pointerdown", handlePointerDown, true);
  }, [active, addGlobalListener, handlePointerDown, removeGlobalListener]);
}
