import { createContext, useContext } from "react";

import type { DragAndDropApi } from "../hooks/useDragAndDrop.types";
import { isDevEnvironment } from "@weekwise/core";

/**
 * Drag and drop store context. Each Calendar provides its own store.
 */
const DragAndDropContext = createContext<DragAndDropApi | undefined>(undefined);

if (isDevEnvironment) {
  DragAndDropContext.displayName = "DragAndDropContext";
}

export default DragAndDropContext;

export function useDragAndDropContext() {
  const context = useContext(DragAndDropContext);

  if (!context) {
    throw new Error("DragAndDropContext is required");
  }

  return context;
}
