import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDragAndDropApi, type DragAndDropApi, type DragAndDropOptions, type TextDropItem } from "../src";

const TASK = "application/x-task";

/** A drag's data as the browser hands it over: its types and their strings. */
function createDataTransfer(data: Record<string, string> = {}) {
  const entries = new Map(Object.entries(data));
  const items = Object.assign(
    [...entries.keys()].map((type) => ({ kind: "string", type })),
    {
      add(value: string, type: string) {
        entries.set(type, value);
        items.push({ kind: "string", type });
      },
    }
  );
  return {
    items,
    get types() {
      return [...entries.keys()];
    },
    getData: (type: string) => entries.get(type) ?? "",
    effectAllowed: "uninitialized",
    dropEffect: "none",
    setDragImage: () => {},
  };
}

type FakeDataTransfer = ReturnType<typeof createDataTransfer>;

function fire(target: EventTarget, type: string, dataTransfer: FakeDataTransfer, clientX = 0, clientY = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  target.dispatchEvent(event);
  return event;
}

function pointer(target: EventTarget, type: string, clientX = 0, clientY = 0) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientX,
    clientY,
  });
  target.dispatchEvent(event);
  return event;
}

function el(parent: HTMLElement, className = "") {
  const element = document.createElement("div");
  element.className = className;
  parent.append(element);
  return element;
}

let page: HTMLElement;

beforeEach(() => {
  page = el(document.body);
});

afterEach(() => {
  page.remove();
  vi.useRealTimers();
});

/** A drop target that takes tasks only. */
function registerTaskTarget(api: DragAndDropApi, element: HTMLElement) {
  const callbacks = { onDrop: vi.fn(), onDropEnter: vi.fn(), onDropExit: vi.fn(), onDropMove: vi.fn() };
  const unregister = api.getState().registerDropTarget(element, {
    data: { id: "target" },
    getDropOperation: (types) => (types.has(TASK) ? "copy" : "cancel"),
    ...callbacks,
  });
  return { ...callbacks, unregister };
}

describe.each<DragAndDropOptions["input"]>(["native", "pointer"])("a drag from elsewhere, %s input", (input) => {
  let api: DragAndDropApi;
  let root: HTMLElement;
  let target: HTMLElement;
  let unregisterRoot: () => void;

  beforeEach(() => {
    api = createDragAndDropApi({ input });
    root = el(page);
    target = el(root);
    unregisterRoot = api.getState().registerRootElement(root);
  });

  afterEach(() => unregisterRoot());

  it("drops on a target that takes its type, and the page does not get it", async () => {
    vi.useFakeTimers();
    const { onDrop, onDropEnter, onDropMove, onDropExit } = registerTaskTarget(api, target);
    const dt = createDataTransfer({ [TASK]: "task-1" });

    expect(fire(target, "dragenter", dt, 10, 20).defaultPrevented).toBe(true);
    expect(onDropEnter).toHaveBeenCalledWith({ type: "dropenter", x: 10, y: 20 });
    expect(fire(target, "dragover", dt, 15, 25).defaultPrevented).toBe(true);
    expect(onDropMove).toHaveBeenCalledWith({ type: "dropmove", x: 15, y: 25 });
    expect(dt.dropEffect).toBe("copy");
    // over the target, though no drag of the store's own
    expect(api.getState().isOver(target)).toBe(true);
    expect(api.getState().isDragging()).toBe(false);

    expect(fire(target, "drop", dt, 15, 25).defaultPrevented).toBe(true);
    expect(onDrop).toHaveBeenCalledTimes(1);
    const [{ items, dropOperation }] = onDrop.mock.calls[0] as [{ items: TextDropItem[]; dropOperation: string }];
    expect(dropOperation).toBe("copy");
    expect(await items[0]?.getText(TASK)).toBe("task-1");
    expect(onDropExit).toHaveBeenCalledTimes(1);

    vi.runAllTimers();
    expect(api.getState().isOver(target)).toBe(false);
    expect(api.getState().canDrop()).toBe(false);
  });

  it("leaves a drag of another type to the page", () => {
    const { onDrop, onDropEnter, onDropMove } = registerTaskTarget(api, target);
    const dt = createDataTransfer({ "text/plain": "hello" });

    fire(target, "dragenter", dt);
    fire(target, "dragover", dt);
    fire(target, "drop", dt);
    expect(dt.dropEffect).toBe("none");
    expect(onDropEnter).not.toHaveBeenCalled();
    expect(onDropMove).not.toHaveBeenCalled();
    expect(onDrop).not.toHaveBeenCalled();
    expect(api.getState().canDrop()).toBe(false);
  });

  it("tells a target that refused the drag when it leaves, as it may show it refused", () => {
    const { onDropEnter, onDropExit } = registerTaskTarget(api, target);
    const dt = createDataTransfer({ "text/plain": "hello" });

    fire(target, "dragenter", dt);
    fire(target, "dragover", dt);
    expect(onDropExit).not.toHaveBeenCalled();
    fire(target, "dragleave", dt);
    expect(onDropEnter).not.toHaveBeenCalled();
    expect(onDropExit).toHaveBeenCalledTimes(1);
  });

  it("ends the drag when it leaves every target", () => {
    const { onDropExit } = registerTaskTarget(api, target);
    const dt = createDataTransfer({ [TASK]: "task-1" });

    fire(target, "dragenter", dt);
    fire(target, "dragover", dt);
    fire(target, "dragleave", dt);
    expect(onDropExit).toHaveBeenCalledTimes(1);
    expect(api.getState().canDrop()).toBe(false);
    expect(api.getState().isOver(target)).toBe(false);
  });
});

describe("a drop target with no root element", () => {
  it("takes a drag from elsewhere", () => {
    const api = createDragAndDropApi({ input: "pointer" });
    const target = el(page);
    const { onDrop } = registerTaskTarget(api, target);
    const dt = createDataTransfer({ [TASK]: "task-1" });

    fire(target, "dragenter", dt);
    expect(fire(target, "dragover", dt).defaultPrevented).toBe(true);
    expect(api.getState().isOver(target)).toBe(true);
    expect(fire(target, "drop", dt).defaultPrevented).toBe(true);
    expect(onDrop).toHaveBeenCalledTimes(1);
  });
});

describe("a pointer source", () => {
  it("needs no root element", async () => {
    const api = createDragAndDropApi({ input: "pointer" });
    const source = el(page);
    const target = el(page);
    const onDragEnd = vi.fn();
    api.getState().registerDragSource(source, { getItems: () => [{ [TASK]: "task-1" }], onDragEnd });
    const { onDrop } = registerTaskTarget(api, target);

    pointer(source, "pointerdown");
    pointer(target, "pointermove", 10, 0);
    expect(api.getState().isDragging()).toBe(true);
    pointer(target, "pointerup", 10, 0);

    expect(onDrop).toHaveBeenCalledTimes(1);
    const [{ items }] = onDrop.mock.calls[0] as [{ items: TextDropItem[] }];
    expect(await items[0]?.getText(TASK)).toBe("task-1");
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "copy", source }));
  });

  it("is cancelled by cancelDrag, as by Escape", () => {
    const api = createDragAndDropApi({ input: "pointer" });
    const source = el(page);
    const target = el(page);
    const onDragEnd = vi.fn();
    api.getState().registerDragSource(source, { getItems: () => [{ [TASK]: "task-1" }], onDragEnd });
    const { onDrop, onDropExit } = registerTaskTarget(api, target);

    pointer(source, "pointerdown");
    pointer(target, "pointermove", 10, 0);
    api.getState().cancelDrag();

    expect(api.getState().isDragging()).toBe(false);
    expect(onDropExit).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "cancel" }));
    // the pointer is no longer followed: its release drops nothing
    pointer(target, "pointerup", 10, 0);
    expect(onDrop).not.toHaveBeenCalled();
    // and nothing happens with no drag
    api.getState().cancelDrag();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});

describe("a source with a selector", () => {
  let container: HTMLElement;
  let first: HTMLElement;
  let second: HTMLElement;
  let inner: HTMLElement;

  beforeEach(() => {
    container = el(page);
    first = el(container, "task");
    second = el(container, "task");
    inner = el(second);
    first.dataset.id = "1";
    second.dataset.id = "2";
  });

  const options = {
    selector: ".task",
    getItems: (source: HTMLElement) => [{ [TASK]: source.dataset.id ?? "" }],
  };

  it("drags the element in it that the pointer pressed, from inside that element too", async () => {
    const api = createDragAndDropApi({ input: "pointer" });
    const target = el(page);
    const onDragStart = vi.fn();
    api.getState().registerDragSource(container, { ...options, onDragStart });
    const { onDrop } = registerTaskTarget(api, target);

    pointer(inner, "pointerdown");
    pointer(target, "pointermove", 10, 0);
    expect(onDragStart).toHaveBeenCalledWith(expect.objectContaining({ source: second }));
    expect(api.getState().isActive(second)).toBe(true);
    expect(api.getState().isActive(first)).toBe(false);
    pointer(target, "pointerup", 10, 0);

    const [{ items }] = onDrop.mock.calls[0] as [{ items: TextDropItem[] }];
    expect(await items[0]?.getText(TASK)).toBe("2");
  });

  it("starts nothing from the container outside its elements", () => {
    const api = createDragAndDropApi({ input: "pointer" });
    const onDragStart = vi.fn();
    api.getState().registerDragSource(container, { ...options, onDragStart });

    pointer(container, "pointerdown");
    pointer(document, "pointermove", 20, 0);
    expect(onDragStart).not.toHaveBeenCalled();
    expect(api.getState().isDragging()).toBe(false);
    pointer(document, "pointerup", 20, 0);
  });

  it("drags the matched element under native input", () => {
    const api = createDragAndDropApi();
    const unregisterRoot = api.getState().registerRootElement(page);
    const onDragStart = vi.fn();
    const onDragEnd = vi.fn();
    api.getState().registerDragSource(container, { ...options, onDragStart, onDragEnd });
    const dt = createDataTransfer();

    fire(inner, "dragstart", dt);
    expect(onDragStart).toHaveBeenCalledWith(expect.objectContaining({ source: second }));
    expect(api.getState().isActive(second)).toBe(true);
    expect(dt.types).toContain(TASK);
    expect(dt.getData(TASK)).toBe("2");

    fire(inner, "dragend", dt);
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ source: second }));
    unregisterRoot();
  });
});
