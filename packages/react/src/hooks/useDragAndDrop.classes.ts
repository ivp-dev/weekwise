import { isString } from "@weekwise/core";

import { CUSTOM_DRAG_TYPE, DIRECTORY_DRAG_TYPE, GENERIC_TYPE } from "./useDragAndDrop.const";
import type {
  GetDragAndDropState,
  IDragTypes,
  RegisterDragSourceOptions,
  SetDragAndDropState,
} from "./useDragAndDrop.types";
import { isNodeInDocument } from "./useDragAndDrop.utils";

export class DragTypes implements IDragTypes {
  private types: Set<string>;
  private includesUnknownTypes: boolean;

  constructor(dataTransfer: DataTransfer) {
    this.types = new Set<string>();

    let hasFiles = false;
    for (const item of dataTransfer.items) {
      if (item.type !== CUSTOM_DRAG_TYPE) {
        if (item.kind === "file") {
          hasFiles = true;
        }

        if (item.type) {
          this.types.add(item.type);
        } else {
          // Files with unknown types or extensions that don't map to a known mime type
          // are sometimes exposed as an empty string by the browser. Map to a generic
          // mime type instead. Note that this could also be a directory as there's no
          // way to determine if something is a file or directory until drop.
          this.types.add(GENERIC_TYPE);
        }
      }
    }

    // In Safari, when dragging files, the dataTransfer.items list is empty, but dataTransfer.types contains "Files".
    // Unfortunately, this doesn't tell us what types of files the user is dragging, so we need to assume that any
    // type the user checks for is included. See https://bugs.webkit.org/show_bug.cgi?id=223517.
    this.includesUnknownTypes = !hasFiles && dataTransfer.types.includes("Files");
  }

  has(type: string | symbol) {
    if (
      this.includesUnknownTypes ||
      (type === DIRECTORY_DRAG_TYPE && this.types.has(GENERIC_TYPE))
    ) {
      return true;
    }

    return isString(type) && this.types.has(type);
  }
}

export class EnterLeaveCounter {
  #entered: Set<Node>;

  constructor() {
    this.#entered = new Set();
  }

  /** Returns true when the first node is entered. */
  public enter(enteringNode: EventTarget | null): boolean {
    const prevSize = this.#entered.size;

    for (const node of this.#entered.values()) {
      if (!isNodeInDocument(node) || !node.contains(enteringNode as Node)) {
        this.#entered.delete(node);
      }
    }

    this.#entered.add(enteringNode as Node);

    return prevSize === 0;
  }

  /** Returns true when the last entered node is left. */
  public leave(leavingNode: EventTarget | null): boolean {
    const prevSize = this.#entered.size;

    this.#entered.delete(leavingNode as Node);

    for (const node of this.#entered.values()) {
      if (!isNodeInDocument(node)) {
        this.#entered.delete(node);
      }
    }

    return prevSize > 0 && this.#entered.size === 0;
  }

  public getEntered() {
    return Array.from(this.#entered);
  }

  public reset(): void {
    this.#entered = new Set();
  }
}

export class DragSourceWatcher {
  constructor(
    rootElement: HTMLElement,
    getState: GetDragAndDropState,
    setState: SetDragAndDropState,
    onEndDrag?: () => void
  ) {
    this.#rootElement = rootElement;
    this.#onEndDrag = onEndDrag;

    this.#getState = getState;
    this.#setState = setState;
  }

  get dragElement() {
    return this.#dragSource as HTMLElement;
  }

  dragStart(e: DragEvent, options: RegisterDragSourceOptions) {
    const MOUSE_MOVE_TIMEOUT = 100;
    if (this.#dragSource) {
      this.teardown();
    }

    this.#timeout = setTimeout(() => {
      this.#rootElement.addEventListener("mousemove", this.#endDragIfSourceWasRemoved, true);
    }, MOUSE_MOVE_TIMEOUT);

    this.#options = options;
    this.#dragSource = e.target;

    if (typeof options.onDragStart === "function") {
      options.onDragStart({
        type: "dragstart",
        x: e.clientX,
        y: e.clientY,
      });
    }
  }

  dragOver(e: DragEvent) {
    this.#setState(({ draggable }) => ({
      // the only way to get the coordinates of the pointer in Firefox
      // for drag element is to get the position of the cursor from the
      // dragover event because of the bug: https://bugzilla.mozilla.org/show_bug.cgi?id=1428225
      draggable: {
        ...draggable,
        x: e.clientX,
        y: e.clientY,
      },
    }));

    if (typeof this.#options?.onDragMove === "function") {
      this.#options.onDragMove({
        type: "dragmove",
        x: e.clientX,
        y: e.clientY,
      });
    }
  }

  dragEnd(e: DragEvent) {
    if (!this.#dragSource) {
      return;
    }

    if (typeof this.#options?.onDragEnd === "function") {
      this.#options.onDragEnd({
        type: "dragend",
        x: e.clientX,
        y: e.clientY,
        dropOperation: this.#getState().droppable.dropOperation,
      });
    }

    this.teardown();
  }

  teardown = () => {
    if (this.#timeout) {
      clearTimeout(this.#timeout);
    }

    this.#dragSource = this.#options = null;
    this.#rootElement.removeEventListener("mousemove", this.#endDragIfSourceWasRemoved, true);
  };

  // dragend is not dispatched if the source node was moved or removed during the drag session
  // https://bugzilla.mozilla.org/show_bug.cgi?id=460801
  #endDragIfSourceWasRemoved = (e: MouseEvent): void => {
    const node = this.#dragSource as Node | null;

    if (node === null || isNodeInDocument(node)) {
      return;
    }

    // a drop would have ended the drag already, so the drag was cancelled
    if (typeof this.#options?.onDragEnd === "function") {
      this.#options.onDragEnd({
        type: "dragend",
        x: e.clientX,
        y: e.clientY,
        dropOperation: "cancel",
      });
    }

    if (typeof this.#onEndDrag === "function") {
      this.#onEndDrag();
    }

    this.teardown();
  };

  #dragSource: EventTarget | null = null;
  #options: RegisterDragSourceOptions | null = null;
  #rootElement: HTMLElement;
  #timeout: ReturnType<typeof setTimeout> | null = null;

  #getState: GetDragAndDropState;
  #setState: SetDragAndDropState;

  #onEndDrag?: (() => void) | undefined;
}
