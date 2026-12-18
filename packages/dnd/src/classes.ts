import { CUSTOM_DRAG_TYPE, DIRECTORY_DRAG_TYPE, GENERIC_TYPE } from "./const";
import type {
  DragItem,
  GetDragAndDropState,
  IDragTypes,
  RegisterDragSourceOptions,
  SetDragAndDropState,
} from "./types";
import { isNodeInDocument, pointOf } from "./utils";

/**
 * Delay before watching for a removed drag source: the browser keeps dispatching
 * mouse events for a short while after dragstart.
 */
const SOURCE_REMOVAL_CHECK_DELAY = 100;

export class DragTypes implements IDragTypes {
  private _types: Set<string>;
  private _includesUnknownTypes: boolean;

  constructor(dataTransfer: DataTransfer) {
    this._types = new Set<string>();

    let hasFiles = false;
    for (const item of dataTransfer.items) {
      if (item.type !== CUSTOM_DRAG_TYPE) {
        if (item.kind === "file") {
          hasFiles = true;
        }

        if (item.type) {
          this._types.add(item.type);
        } else {
          // Files with unknown types or extensions that don't map to a known mime type
          // are sometimes exposed as an empty string by the browser. Map to a generic
          // mime type instead. Note that this could also be a directory as there's no
          // way to determine if something is a file or directory until drop.
          this._types.add(GENERIC_TYPE);
        }
      }
    }

    // In Safari, when dragging files, the dataTransfer.items list is empty, but dataTransfer.types contains "Files".
    // Unfortunately, this doesn't tell us what types of files the user is dragging, so we need to assume that any
    // type the user checks for is included. See https://bugs.webkit.org/show_bug.cgi?id=223517.
    this._includesUnknownTypes = !hasFiles && dataTransfer.types.includes("Files");
  }

  has(type: string | symbol) {
    if (this._includesUnknownTypes || (type === DIRECTORY_DRAG_TYPE && this._types.has(GENERIC_TYPE))) {
      return true;
    }

    return typeof type === "string" && this._types.has(type);
  }
}

/** The types of the items of a pointer drag: their keys, as no data transfer carries them. */
export class ItemDragTypes implements IDragTypes {
  private _types: Set<string>;

  constructor(items: DragItem[]) {
    this._types = new Set(items.flatMap((item) => Object.keys(item)));
  }

  has(type: string | symbol) {
    return typeof type === "string" && this._types.has(type);
  }
}

export class EnterLeaveCounter {
  private _entered: Set<Node>;

  constructor() {
    this._entered = new Set();
  }

  /** Returns true when the first node is entered. */
  public enter(enteringNode: EventTarget | null): boolean {
    const prevSize = this._entered.size;

    for (const node of this._entered.values()) {
      if (!isNodeInDocument(node) || !node.contains(enteringNode as Node)) {
        this._entered.delete(node);
      }
    }

    this._entered.add(enteringNode as Node);

    return prevSize === 0;
  }

  /** Returns true when the last entered node is left. */
  public leave(leavingNode: EventTarget | null): boolean {
    const prevSize = this._entered.size;

    this._entered.delete(leavingNode as Node);

    for (const node of this._entered.values()) {
      if (!isNodeInDocument(node)) {
        this._entered.delete(node);
      }
    }

    return prevSize > 0 && this._entered.size === 0;
  }

  public reset(): void {
    this._entered = new Set();
  }
}

export class DragSourceWatcher {
  constructor(
    rootElement: HTMLElement,
    getState: GetDragAndDropState,
    setState: SetDragAndDropState,
    onEndDrag?: () => void
  ) {
    this._rootElement = rootElement;
    this._onEndDrag = onEndDrag;

    this._getState = getState;
    this._setState = setState;
  }

  dragStart(e: DragEvent, options: RegisterDragSourceOptions, source: HTMLElement) {
    if (this._dragSource) {
      this.teardown();
    }

    this._timeout = setTimeout(() => {
      this._rootElement.addEventListener("mousemove", this._endDragIfSourceWasRemoved, true);
    }, SOURCE_REMOVAL_CHECK_DELAY);

    this._options = options;
    this._dragSource = source;

    options.onDragStart?.({ type: "dragstart", ...pointOf(e), source });
  }

  dragOver(e: DragEvent) {
    this._setState(({ draggable }) => ({
      // the only way to get the coordinates of the pointer in Firefox
      // for drag element is to get the position of the cursor from the
      // dragover event because of the bug: https://bugzilla.mozilla.org/show_bug.cgi?id=1428225
      draggable: {
        ...draggable,
        x: e.clientX,
        y: e.clientY,
      },
    }));

    if (this._dragSource) {
      this._options?.onDragMove?.({ type: "dragmove", ...pointOf(e), source: this._dragSource });
    }
  }

  dragEnd(e: DragEvent) {
    if (!this._dragSource) {
      return;
    }

    this._options?.onDragEnd?.({
      type: "dragend",
      ...pointOf(e),
      source: this._dragSource,
      dropOperation: this._getState().droppable.dropOperation,
    });

    this.teardown();
  }

  teardown = () => {
    if (this._timeout) {
      clearTimeout(this._timeout);
      this._timeout = null;
    }

    this._dragSource = this._options = null;
    this._rootElement.removeEventListener("mousemove", this._endDragIfSourceWasRemoved, true);
  };

  // dragend is not dispatched if the source node was moved or removed during the drag session
  // https://bugzilla.mozilla.org/show_bug.cgi?id=460801
  private _endDragIfSourceWasRemoved = (e: MouseEvent): void => {
    const node = this._dragSource;

    if (node === null || isNodeInDocument(node)) {
      return;
    }

    // a drop would have ended the drag already, so the drag was cancelled
    this._options?.onDragEnd?.({ type: "dragend", ...pointOf(e), source: node, dropOperation: "cancel" });
    this._onEndDrag?.();

    this.teardown();
  };

  /** The element being dragged. */
  private _dragSource: HTMLElement | null = null;
  private _options: RegisterDragSourceOptions | null = null;
  private _rootElement: HTMLElement;
  private _timeout: ReturnType<typeof setTimeout> | null = null;

  private _getState: GetDragAndDropState;
  private _setState: SetDragAndDropState;

  private _onEndDrag?: (() => void) | undefined;
}
