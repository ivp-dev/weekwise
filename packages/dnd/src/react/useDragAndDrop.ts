import { useSyncExternalStoreWithSelector } from "use-sync-external-store/shim/with-selector";

import type { DragAndDropSelector, DragAndDropState } from "../types";
import { useDragAndDropContext } from "./DragAndDropContext";
import { shallowEqual } from "@weekwise/core";

/**
 * Subscribes to a slice of the drag and drop store from the nearest `DragAndDropContext`.
 * The component re-renders only when the selected slice changes (shallow comparison by default).
 */
export function useDragAndDrop<DragAndDropSelection>(
  selector: DragAndDropSelector<DragAndDropSelection>,
  equalityFn: (a: DragAndDropSelection, b: DragAndDropSelection) => boolean = shallowEqual
) {
  const api = useDragAndDropContext();

  return useSyncExternalStoreWithSelector<DragAndDropState, DragAndDropSelection>(
    api.subscribe,
    api.getState,
    api.getInitialState,
    selector,
    equalityFn
  );
}
