import { DragSourceWatcher } from "./classes";
import type { DragAndDropContext } from "./context";
import { listen } from "./dom";
import type { DragInput } from "./input";
import { getFallbackImage, stopEvent } from "./utils";

/**
 * Registers the element that contains the store's native drag sources and drop targets: it
 * follows each native drag session and publishes, once per event, the sources and targets the
 * event passed through. Returns a function that unregisters it.
 */
export function registerRootElement(context: DragAndDropContext, input: DragInput, element: HTMLElement): () => void {
  if (context.watcher) {
    throw new Error("This drag and drop store already has a root element: unregister it first or create another store");
  }

  const view = element.ownerDocument.defaultView;
  input.prepareRoot();

  // handled in the capture phase so the drag ends even if a descendant stops propagation
  const endDrag = () => {
    context.cancelDragEndAfterDrop();
    context.resetEnterLeave();
    view?.removeEventListener("drop", stopEvent);
    context.setDraggable({ dragTargets: new Map(), isDragging: false });
  };

  const watcher = new DragSourceWatcher(element, context.getState, context.setState, endDrag);
  context.watcher = watcher;

  const unlisten = listen(
    element,
    {
      dragstart(e) {
        if (e.defaultPrevented) {
          return;
        }

        context.resetEnterLeave();
        context.setDraggable({ isDragging: true, dragTargets: context.sources.take() });

        const image = getFallbackImage();
        if (image.complete) {
          e.dataTransfer?.setDragImage(image, -20, -20);
        }

        // a drop outside every drop target must not reach the page (e.g. open a dropped link)
        view?.addEventListener("drop", stopEvent, { once: true });
      },
      drag() {
        context.setDraggable({ dragTargets: context.sources.take() });
      },
      dragenter(e) {
        const targets = context.entered.take();

        if (targets.size > 0) {
          context.setDroppable({ dropTargets: targets });
        }

        if (context.canDrop()) {
          context.setDropEffect(e);
          e.preventDefault();
        }
      },
      dragover(e) {
        e.preventDefault();

        const targets = context.over.take();

        if (context.isDragging() || context.isForeignDrag) {
          context.setDroppable({ dropTargets: targets });
        }

        context.setDropEffect(e);
      },
      drop(e) {
        // dragend is not dispatched if the source node was moved or removed during the drag
        // session: end the drag on drop, otherwise DragSourceWatcher ends it on mousemove
        // https://bugzilla.mozilla.org/show_bug.cgi?id=460801
        // must run before the drop operation is reset so onDragEnd receives the actual operation
        watcher.dragEnd(e);

        context.setDroppable({ dropOperation: "cancel", dropTargets: new Map() });

        context.scheduleDragEndAfterDrop();
      },
    },
    {
      dragstart: () => context.sources.clear(),
      drag: () => context.sources.clear(),
      dragend: endDrag,
      dragenter: () => context.entered.clear(),
      dragover: () => context.over.clear(),
      drop(e) {
        e.preventDefault();
        context.enterLeave.reset();
      },
    }
  );

  return () => {
    context.abortPointerDrag?.();
    unlisten();
    watcher.teardown();
    context.cancelDragEndAfterDrop();

    if (context.watcher === watcher) {
      context.watcher = null;
    }

    context.sources.clear();
    context.entered.clear();
    context.over.clear();
  };
}
