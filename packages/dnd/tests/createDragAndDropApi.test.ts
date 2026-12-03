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
