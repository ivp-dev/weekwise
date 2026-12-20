import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDragAndDropApi, type DragAndDropApi } from "../src";

type FakeDataTransfer = {
  items: { kind: string; type: string }[] & { add(value: string, type: string): void };
  readonly types: string[];
  getData(type: string): string;
  effectAllowed: string;
  dropEffect: string;
  setDragImage(): void;
};

function createDataTransfer(): FakeDataTransfer {
  const data = new Map<string, string>();
  const items = Object.assign([] as { kind: string; type: string }[], {
    add(value: string, type: string) {
      data.set(type, value);
      items.push({ kind: "string", type });
    },
  });

  return {
    items,
    get types() {
      return [...data.keys()];
    },
    getData: (type) => data.get(type) ?? "",
    effectAllowed: "uninitialized",
    dropEffect: "none",
    setDragImage: () => {},
  };
}

function fire(
  target: EventTarget,
  type: string,
  dataTransfer: FakeDataTransfer,
  coords: { clientX?: number; clientY?: number } = {}
) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...coords });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  target.dispatchEvent(event);
  return event;
}

function el(parent: HTMLElement) {
  const element = document.createElement("div");
  parent.append(element);
  return element;
}

describe("createDragAndDropApi", () => {
  let api: DragAndDropApi;
  let root: HTMLElement;
  let source: HTMLElement;
  let targetA: HTMLElement;
  let targetB: HTMLElement;
  let dt: FakeDataTransfer;
  let unregisterRoot: () => void;

  beforeEach(() => {
    api = createDragAndDropApi();
    root = el(document.body);
    source = el(root);
    targetA = el(root);
    targetB = el(root);
    dt = createDataTransfer();
    unregisterRoot = api.getState().registerRootElement(root);
  });

  afterEach(() => {
    unregisterRoot();
    root.remove();
    vi.useRealTimers();
  });

  function registerSource(overrides = {}) {
    const onDragEnd = vi.fn();
    api.getState().registerDragSource(source, {
      getItems: () => [{ event: "data" }],
      getAllowedDropOperations: () => ["move"],
      onDragEnd,
      ...overrides,
    });
    return onDragEnd;
  }

  function registerTarget(element: HTMLElement) {
    const callbacks = {
      onDrop: vi.fn(),
      onDropEnter: vi.fn(),
      onDropExit: vi.fn(),
      onDropMove: vi.fn(),
    };
    api.getState().registerDropTarget(element, { data: {}, ...callbacks });
    return callbacks;
  }

  it("calls onDragEnd once with the actual drop operation", () => {
    const onDragEnd = registerSource();
    const a = registerTarget(targetA);
    const a1 = el(targetA);

    fire(source, "dragstart", dt);
    fire(a1, "dragenter", dt);
    fire(a1, "drop", dt, { clientX: 3, clientY: 4 });
    fire(source, "dragend", dt);

    expect(a.onDrop).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "move" }));
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "move" }));
  });

  it("reads the items once, where the drag started, however long it goes on", () => {
    const getItems = vi.fn(() => [{ event: "data" }]);
    registerSource({ getItems });

    fire(source, "dragstart", dt, { clientX: 3, clientY: 4 });
    fire(source, "drag", dt, { clientX: 30, clientY: 40 });
    fire(source, "drag", dt, { clientX: 50, clientY: 60 });

    expect(getItems).toHaveBeenCalledTimes(1);
    expect(getItems).toHaveBeenCalledWith(source, { x: 3, y: 4 });
  });

  it("reports pointer coordinates in onDropMove", () => {
    registerSource();
    const a = registerTarget(targetA);

    fire(source, "dragstart", dt);
    fire(targetA, "dragenter", dt);
    fire(targetA, "dragover", dt, { clientX: 5, clientY: 9 });

    expect(a.onDropMove).toHaveBeenCalledWith({ type: "dropmove", x: 5, y: 9 });
  });

  it("does not re-enter when moving between children of the same target", () => {
    registerSource();
    const a = registerTarget(targetA);
    const a1 = el(targetA);
    const a2 = el(targetA);

    fire(source, "dragstart", dt);
    fire(a1, "dragenter", dt);
    fire(a2, "dragenter", dt);
    fire(a1, "dragleave", dt);

    expect(a.onDropEnter).toHaveBeenCalledTimes(1);
    expect(a.onDropExit).not.toHaveBeenCalled();
  });

  it("exits the previous target and keeps the drop state when moving to another target", () => {
    registerSource();
    const a = registerTarget(targetA);
    const b = registerTarget(targetB);
    const a1 = el(targetA);
    const b1 = el(targetB);

    fire(source, "dragstart", dt);
    fire(a1, "dragenter", dt);
    fire(b1, "dragenter", dt);
    fire(a1, "dragleave", dt);

    expect(a.onDropExit).toHaveBeenCalledTimes(1);
    expect(b.onDropEnter).toHaveBeenCalledTimes(1);
    expect(api.getState().droppable.dropOperation).toBe("move");

    fire(b1, "dragleave", dt);

    expect(b.onDropExit).toHaveBeenCalledTimes(1);
    expect(api.getState().droppable.dropOperation).toBe("cancel");
  });

  it("sets effectAllowed to none when no operations are allowed", () => {
    registerSource({ getAllowedDropOperations: () => [] });

    fire(source, "dragstart", dt);

    expect(dt.effectAllowed).toBe("none");
  });

  it("ends a cancelled drag whose source was removed", () => {
    vi.useFakeTimers();
    const onDragEnd = registerSource();

    fire(source, "dragstart", dt);
    expect(api.getState().isDragging()).toBe(true);

    source.remove();
    vi.advanceTimersByTime(100);
    root.dispatchEvent(new MouseEvent("mousemove", { clientX: 1, clientY: 2 }));

    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith({
      type: "dragend",
      x: 1,
      y: 2,
      source,
      dropOperation: "cancel",
    });
    expect(api.getState().isDragging()).toBe(false);
  });

  it("ends the drag when a descendant stops dragend propagation", () => {
    const onDragEnd = registerSource();
    source.addEventListener("dragend", (e) => e.stopPropagation());

    fire(source, "dragstart", dt);
    expect(api.getState().isDragging()).toBe(true);

    fire(source, "dragend", dt);

    expect(api.getState().isDragging()).toBe(false);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  it("keeps stores isolated between calendars", () => {
    const otherApi = createDragAndDropApi();
    const otherRoot = el(document.body);
    otherApi.getState().registerRootElement(otherRoot)();
    otherRoot.remove();

    registerSource();

    expect(() => fire(source, "dragstart", dt)).not.toThrow();
    expect(api.getState().isDragging()).toBe(true);
    expect(otherApi.getState().isDragging()).toBe(false);
  });

  it("cancels the drop when the source allows no operations", () => {
    registerSource({ getAllowedDropOperations: () => [] });
    registerTarget(targetA);

    fire(source, "dragstart", dt);
    fire(targetA, "dragenter", dt);

    expect(api.getState().droppable.dropOperation).toBe("cancel");
    expect(api.getState().canDrop()).toBe(false);
  });

  it("refuses a second root element while the first is registered", () => {
    expect(() => api.getState().registerRootElement(el(document.body))).toThrow(/root element/);

    unregisterRoot();
    unregisterRoot = api.getState().registerRootElement(root);
    registerSource();
    fire(source, "dragstart", dt);

    expect(api.getState().isDragging()).toBe(true);
  });

  it("removes every listener when a drop target is unregistered", () => {
    registerSource();
    const onDropEnter = vi.fn();
    const unregister = api.getState().registerDropTarget(targetA, { data: {}, onDropEnter });
    unregister();

    fire(source, "dragstart", dt);
    fire(targetA, "dragenter", dt);

    expect(onDropEnter).not.toHaveBeenCalled();
    expect(api.getState().droppable.dropTargets.size).toBe(0);
  });

  it("publishes the drop target data while the drag is over it", () => {
    registerSource();
    api.getState().registerDropTarget(targetA, { data: { day: 1 } });

    fire(source, "dragstart", dt);
    fire(targetA, "dragenter", dt);
    fire(targetA, "dragover", dt, { clientX: 1, clientY: 1 });

    expect([...api.getState().droppable.dropTargets.values()]).toEqual([{ day: 1 }]);
    expect(api.getState().isOver(targetA)).toBe(true);
    expect(dt.dropEffect).toBe("move");
  });
});

describe("createDragAndDropApi with pointer input", () => {
  let api: DragAndDropApi;
  let root: HTMLElement;
  let source: HTMLElement;
  let targetA: HTMLElement;
  let targetB: HTMLElement;
  let unregisterRoot: () => void;

  function pointer(target: EventTarget, type: string, clientX = 0, clientY = 0, init: PointerEventInit = {}) {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX,
      clientY,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  }

  beforeEach(() => {
    api = createDragAndDropApi({ input: "pointer" });
    root = el(document.body);
    source = el(root);
    targetA = el(root);
    targetB = el(root);
    unregisterRoot = api.getState().registerRootElement(root);
  });

  afterEach(() => {
    unregisterRoot();
    root.remove();
  });

  function registerSource() {
    const callbacks = { onDragStart: vi.fn(), onDragMove: vi.fn(), onDragEnd: vi.fn() };
    api.getState().registerDragSource(source, {
      getItems: () => [{ event: "data" }],
      getAllowedDropOperations: () => ["move"],
      ...callbacks,
    });
    return callbacks;
  }

  function registerTarget(element: HTMLElement, data = {}) {
    const callbacks = {
      onDrop: vi.fn(),
      onDropEnter: vi.fn(),
      onDropExit: vi.fn(),
      onDropMove: vi.fn(),
    };
    api.getState().registerDropTarget(element, { data, ...callbacks });
    return callbacks;
  }

  it("reads the items of the source with the point it was grabbed at", () => {
    const getItems = vi.fn(() => [{ event: "data" }]);
    api.getState().registerDragSource(source, { getItems });

    pointer(source, "pointerdown", 10, 15);
    pointer(source, "pointermove", 20, 30);

    expect(getItems).toHaveBeenCalledWith(source, { x: 10, y: 15 });
  });

  it("marks drag sources as not natively draggable", () => {
    expect(api.getState().draggable.attributes).toEqual({ draggable: false, "data-drag-source": "" });
  });

  it("starts a drag once the pointer has moved past the threshold", () => {
    const { onDragStart } = registerSource();

    pointer(source, "pointerdown", 10, 10);
    pointer(source, "pointermove", 12, 11);
    expect(api.getState().isDragging()).toBe(false);

    pointer(source, "pointermove", 20, 10);
    expect(api.getState().isDragging()).toBe(true);
    expect(api.getState().isActive(source)).toBe(true);
    expect(onDragStart).toHaveBeenCalledWith({ type: "dragstart", x: 10, y: 10, source });

    pointer(source, "pointerup", 20, 10);
    expect(api.getState().isDragging()).toBe(false);
  });

  it("drops the items on the target under the pointer", async () => {
    const { onDragEnd, onDragMove } = registerSource();
    const a = registerTarget(targetA, { day: 1 });
    const child = el(targetA);

    pointer(source, "pointerdown", 0, 0);
    pointer(child, "pointermove", 30, 40);

    expect(a.onDropEnter).toHaveBeenCalledTimes(1);
    expect(a.onDropMove).toHaveBeenCalledWith({ type: "dropmove", x: 30, y: 40 });
    expect(onDragMove).toHaveBeenCalledWith({ type: "dragmove", x: 30, y: 40, source });
    expect([...api.getState().droppable.dropTargets.values()]).toEqual([{ day: 1 }]);
    expect(api.getState().canDrop()).toBe(true);

    pointer(child, "pointerup", 31, 41);

    expect(a.onDrop).toHaveBeenCalledTimes(1);
    const [drop] = a.onDrop.mock.calls[0];
    expect(drop).toMatchObject({ type: "drop", x: 31, y: 41, dropOperation: "move" });
    expect(drop.items[0].kind).toBe("text");
    expect(drop.items[0].types.has("event")).toBe(true);
    await expect(drop.items[0].getText("event")).resolves.toBe("data");
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "move" }));
    expect(api.getState().droppable.dropTargets.size).toBe(0);
  });

  it("exits a target the pointer leaves for another", () => {
    registerSource();
    const a = registerTarget(targetA);
    const b = registerTarget(targetB);

    pointer(source, "pointerdown", 0, 0);
    pointer(targetA, "pointermove", 10, 0);
    pointer(targetB, "pointermove", 20, 0);

    expect(a.onDropExit).toHaveBeenCalledTimes(1);
    expect(b.onDropEnter).toHaveBeenCalledTimes(1);
    expect(api.getState().isOver(targetB)).toBe(true);
    expect(api.getState().isOver(targetA)).toBe(false);
  });

  it("does not drop where the target refuses the items", () => {
    const { onDragEnd } = registerSource();
    const onDrop = vi.fn();
    api.getState().registerDropTarget(targetA, { data: {}, onDrop, getDropOperation: () => "cancel" });

    pointer(source, "pointerdown", 0, 0);
    pointer(targetA, "pointermove", 10, 0);
    expect(api.getState().canDrop()).toBe(false);

    pointer(targetA, "pointerup", 10, 0);
    expect(onDrop).not.toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "cancel" }));
  });

  it("cancels the drag on Escape", () => {
    const { onDragEnd } = registerSource();
    const a = registerTarget(targetA);

    pointer(source, "pointerdown", 0, 0);
    pointer(targetA, "pointermove", 10, 0);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(api.getState().isDragging()).toBe(false);
    expect(a.onDropExit).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "cancel" }));

    pointer(targetA, "pointerup", 10, 0);
    expect(a.onDrop).not.toHaveBeenCalled();
  });

  it("leaves a press another gesture took", () => {
    const { onDragStart } = registerSource();
    const handle = el(source);
    handle.addEventListener("pointerdown", (e) => e.preventDefault());

    pointer(handle, "pointerdown", 0, 0);
    pointer(handle, "pointermove", 50, 0);

    expect(onDragStart).not.toHaveBeenCalled();
    expect(api.getState().isDragging()).toBe(false);
  });

  it("ignores other buttons and pointers", () => {
    const { onDragStart } = registerSource();

    pointer(source, "pointerdown", 0, 0, { button: 2 });
    pointer(source, "pointermove", 50, 0);
    pointer(source, "pointerup", 50, 0);

    pointer(source, "pointerdown", 0, 0);
    pointer(source, "pointermove", 50, 0, { pointerId: 2 });

    expect(onDragStart).not.toHaveBeenCalled();
    pointer(source, "pointerup", 0, 0);
  });

  it("finds the target under an element drawn over it but outside every target", () => {
    registerSource();
    const a = registerTarget(targetA, { day: 1 });
    // e.g. another event's button, in a bar drawn over the days
    const cover = el(root);
    const inTarget = el(targetA);
    const elementsFromPoint = vi.fn(() => [cover, inTarget, targetA, root, document.body]);
    Object.defineProperty(document, "elementsFromPoint", { value: elementsFromPoint, configurable: true });

    try {
      pointer(source, "pointerdown", 0, 0);
      pointer(cover, "pointermove", 10, 20);

      expect(elementsFromPoint).toHaveBeenCalledWith(10, 20);
      expect(api.getState().isOver(targetA)).toBe(true);
      expect(api.getState().canDrop()).toBe(true);

      pointer(cover, "pointerup", 10, 20);
      expect(a.onDrop).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(document, "elementsFromPoint");
    }
  });

  it("keeps a press on a source from selecting text", () => {
    registerSource();
    const select = () => {
      const event = new Event("selectstart", { bubbles: true, cancelable: true });
      source.dispatchEvent(event);
      return event.defaultPrevented;
    };

    pointer(source, "pointerdown", 0, 0);
    expect(select()).toBe(true);

    pointer(source, "pointerup", 0, 0);
    expect(select()).toBe(false);
  });

  it("keeps a native drag from starting in the source", () => {
    registerSource();
    const event = new MouseEvent("dragstart", { bubbles: true, cancelable: true });
    source.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(api.getState().isDragging()).toBe(false);
  });

  it("cancels the drag in progress when the root is unregistered", () => {
    const { onDragEnd } = registerSource();

    pointer(source, "pointerdown", 0, 0);
    pointer(source, "pointermove", 50, 0);
    unregisterRoot();

    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dropOperation: "cancel" }));
    expect(api.getState().isDragging()).toBe(false);
    unregisterRoot = () => {};
  });
});

describe("the native drag image", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("is loaded before the first drag and set only once loaded", async () => {
    // Safari cancels a drag whose image has not loaded yet: the image must not be created on dragstart
    const images: { complete: boolean; src: string }[] = [];
    vi.stubGlobal(
      "Image",
      class {
        complete = false;
        src = "";
        constructor() {
          images.push(this);
        }
      }
    );
    vi.resetModules();
    const { createDragAndDropApi: create } = await import("../src");

    const api = create();
    const root = el(document.body);
    const source = el(root);
    const unregister = api.getState().registerRootElement(root);
    api.getState().registerDragSource(source, { getItems: () => [{ event: "data" }] });

    expect(images).toHaveLength(1);
    const [image] = images;
    if (!image) throw new Error("No drag image");

    const dt = createDataTransfer();
    const setDragImage = vi.spyOn(dt, "setDragImage");
    fire(source, "dragstart", dt);
    fire(source, "dragend", dt);
    // not loaded yet: the browser's own drag image, rather than a cancelled drag
    expect(setDragImage).not.toHaveBeenCalled();

    image.complete = true;
    fire(source, "dragstart", dt);
    fire(source, "dragend", dt);
    expect(setDragImage).toHaveBeenCalledWith(image, -20, -20);

    unregister();
    root.remove();
  });
});

describe("createDragAndDropApi with a touch delay", () => {
  const TOUCH_DELAY = 500;
  let api: DragAndDropApi;
  let root: HTMLElement;
  let source: HTMLElement;
  let unregisterRoot: () => void;

  function pointer(target: EventTarget, type: string, clientX: number, clientY: number, pointerType = "touch") {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType,
        clientX,
        clientY,
      })
    );
  }

  /** Dispatches a cancelable `touchmove` on the source: whether the page would scroll under it. */
  function touchMoveScrolls() {
    const event = new Event("touchmove", { bubbles: true, cancelable: true });
    source.dispatchEvent(event);
    return !event.defaultPrevented;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = createDragAndDropApi({ input: "pointer", touchDelay: TOUCH_DELAY });
    root = document.createElement("div");
    source = document.createElement("div");
    root.append(source);
    document.body.append(root);
    unregisterRoot = api.getState().registerRootElement(root);
  });

  afterEach(() => {
    unregisterRoot();
    root.remove();
    vi.useRealTimers();
  });

  function registerSource() {
    const callbacks = { onDragStart: vi.fn(), onDragMove: vi.fn(), onDragEnd: vi.fn() };
    api.getState().registerDragSource(source, { getItems: () => [{ event: "data" }], ...callbacks });
    return callbacks;
  }

  it("starts a touch drag after the hold, under the finger, and stops the page scrolling", () => {
    const { onDragStart, onDragMove, onDragEnd } = registerSource();

    pointer(source, "pointerdown", 10, 10);
    vi.advanceTimersByTime(TOUCH_DELAY - 1);
    expect(api.getState().isDragging()).toBe(false);
    expect(touchMoveScrolls()).toBe(true);

    vi.advanceTimersByTime(1);
    expect(api.getState().isDragging()).toBe(true);
    expect(onDragStart).toHaveBeenCalledWith({ type: "dragstart", x: 10, y: 10, source });
    expect(onDragMove).toHaveBeenCalledWith({ type: "dragmove", x: 10, y: 10, source });
    expect(touchMoveScrolls()).toBe(false);

    pointer(source, "pointermove", 10, 60);
    expect(onDragMove).toHaveBeenLastCalledWith({ type: "dragmove", x: 10, y: 60, source });

    pointer(source, "pointerup", 10, 60);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(touchMoveScrolls()).toBe(true);
  });

  it("leaves a touch that moves before the hold to the page", () => {
    const { onDragStart } = registerSource();

    pointer(source, "pointerdown", 10, 10);
    pointer(source, "pointermove", 10, 40);
    vi.advanceTimersByTime(TOUCH_DELAY);
    pointer(source, "pointermove", 10, 80);
    pointer(source, "pointerup", 10, 80);

    expect(onDragStart).not.toHaveBeenCalled();
    expect(api.getState().isDragging()).toBe(false);
  });

  it("ignores a touch lifted before the hold", () => {
    const { onDragStart } = registerSource();

    pointer(source, "pointerdown", 10, 10);
    pointer(source, "pointerup", 10, 10);
    vi.advanceTimersByTime(TOUCH_DELAY);

    expect(onDragStart).not.toHaveBeenCalled();
  });

  it("drags a mouse past the threshold at once", () => {
    const { onDragStart } = registerSource();

    pointer(source, "pointerdown", 10, 10, "mouse");
    pointer(source, "pointermove", 30, 10, "mouse");

    expect(onDragStart).toHaveBeenCalledTimes(1);
    pointer(source, "pointerup", 30, 10, "mouse");
  });
});
