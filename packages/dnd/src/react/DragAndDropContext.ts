import { createContext, useContext } from "react";

import type { DragAndDropApi } from "../types";

/**
 * Drag and drop store context. Provide a store from `createDragAndDropApi()` per drag and drop root.
 */
export const DragAndDropContext = createContext<DragAndDropApi | undefined>(undefined);

DragAndDropContext.displayName = "DragAndDropContext";

export function useDragAndDropContext() {
  const context = useContext(DragAndDropContext);

  if (!context) {
    throw new Error("DragAndDropContext is required");
  }

  return context;
}
