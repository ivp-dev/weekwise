import { BITS_TO_EFFECT_ALLOWED } from "./const";
import type { DragAndDropContext } from "./context";
import { listen, sourceOf } from "./dom";
import type { DragInput } from "./input";
import type { RegisterDragSourceOptions } from "./types";
import { getFallbackImage, operationsToBits, pointOf, writeToDataTransfer } from "./utils";

/** The browser's drag and drop: a drag can leave the page and carry its data to other apps. */
export function createNativeInput(context: DragAndDropContext): DragInput {
  return {
    draggable: true,
    // Safari cancels a drag whose image is not loaded yet: load it before the first drag
    prepareRoot: getFallbackImage,
    registerDragSource: (element, options) => registerNativeDragSource(context, element, options),
  };
}

function registerNativeDragSource(
  context: DragAndDropContext,
  element: HTMLElement,
  options: RegisterDragSourceOptions
): () => void {
  // the element dragged, from dragstart to dragend
  let dragged: HTMLElement | null = null;

  return listen(element, {
    dragstart(e) {
      if (e.defaultPrevented) {
        return;
      }

      const source = sourceOf(element, options, e.target);
      if (!source) {
        return;
      }

      const { watcher } = context;
      if (!watcher) {
        throw new Error("A drag source must be inside the element registered with registerRootElement");
      }

      dragged = source;
      const items = options.getItems(source);
      context.sources.add(source, items);

      const allowedOperations = operationsToBits(options.getAllowedDropOperations?.(source));

      if (e.dataTransfer) {
        writeToDataTransfer(e.dataTransfer, items);
        e.dataTransfer.effectAllowed = BITS_TO_EFFECT_ALLOWED[allowedOperations] ?? "none";
      }

      watcher.dragStart(e, options, source);

      context.setDroppable({ allowedOperations });
      context.setDraggable(pointOf(e));
    },
    drag() {
      if (dragged) context.sources.add(dragged, options.getItems(dragged));
    },
    dragend(e) {
      // options.onDragEnd is invoked by DragSourceWatcher
      context.watcher?.dragEnd(e);
      dragged = null;
    },
  });
}
