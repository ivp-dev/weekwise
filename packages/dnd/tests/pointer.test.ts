import { blockTouchScroll, trackPointer, type PointerGesture } from "../src";

function pointer(target: EventTarget, type: string, clientX = 0, clientY = 0, pointerType = "mouse", pointerId = 1) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId,
    isPrimary: true,
    button: 0,
    pointerType,
    clientX,
    clientY,
  });
  target.dispatchEvent(event);
  return event;
}

function gesture(overrides: Partial<PointerGesture> = {}) {
  return {
    onStart: vi.fn(),
    onMove: vi.fn(),
    onEnd: vi.fn(),
    onCancel: vi.fn(),
    onStop: vi.fn(),
    ...overrides,
  } satisfies PointerGesture;
}

describe("trackPointer", () => {
  let element: HTMLElement;

  beforeEach(() => {
    element = document.body.appendChild(document.createElement("div"));
  });

  afterEach(() => {
    element.remove();
    vi.useRealTimers();
  });

  it("starts once the pointer moves the threshold, and ends on release", () => {
    const session = gesture();
    const tracking = trackPointer(pointer(element, "pointerdown"), 4, session);

    pointer(document, "pointermove", 3, 0);
    expect(session.onStart).not.toHaveBeenCalled();

    pointer(document, "pointermove", 5, 0);
    expect(session.onStart).toHaveBeenCalledTimes(1);
    expect(session.onMove).toHaveBeenCalledTimes(1);

    pointer(document, "pointerup", 6, 0);
    expect(session.onEnd).toHaveBeenCalledTimes(1);
    expect(session.onStop).toHaveBeenCalledTimes(1);
    expect(tracking.isTracking()).toBe(false);

    // no longer followed
    pointer(document, "pointermove", 20, 0);
    expect(session.onMove).toHaveBeenCalledTimes(1);
  });

  it("cancels on its own pointer's cancel, not on another pointer's", () => {
    const session = gesture();
    trackPointer(pointer(element, "pointerdown", 0, 0, "touch"), 4, session);
    pointer(document, "pointermove", 10, 0, "touch");

    // a second finger's pan
    pointer(document, "pointercancel", 50, 50, "touch", 2);
    expect(session.onCancel).not.toHaveBeenCalled();

    pointer(document, "pointercancel", 10, 0, "touch");
    expect(session.onCancel).toHaveBeenCalledTimes(1);
  });

  it("ends a press that never moved without a gesture", () => {
    const session = gesture();
    trackPointer(pointer(element, "pointerdown"), 4, session);
    pointer(document, "pointerup");
    expect(session.onStart).not.toHaveBeenCalled();
    expect(session.onEnd).not.toHaveBeenCalled();
    expect(session.onStop).toHaveBeenCalledTimes(1);
  });

  it("gives the gesture up when onStart returns false", () => {
    const session = gesture({ onStart: vi.fn(() => false) });
    const tracking = trackPointer(pointer(element, "pointerdown"), 4, session);
    pointer(document, "pointermove", 10, 0);
    expect(session.onMove).not.toHaveBeenCalled();
    expect(tracking.isTracking()).toBe(false);
    expect(session.onStop).toHaveBeenCalledTimes(1);
  });

  it("cancels on Escape, once however often it is aborted", () => {
    const session = gesture();
    const tracking = trackPointer(pointer(element, "pointerdown"), 4, session);
    pointer(document, "pointermove", 10, 0);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    tracking.abort();
    expect(session.onCancel).toHaveBeenCalledTimes(1);
    expect(session.onStop).toHaveBeenCalledTimes(1);
    expect(session.onEnd).not.toHaveBeenCalled();
  });

  it("runs onMove again at the last position on refresh, once started", () => {
    const session = gesture();
    const tracking = trackPointer(pointer(element, "pointerdown"), 4, session);
    tracking.refresh();
    expect(session.onMove).not.toHaveBeenCalled();

    const move = pointer(document, "pointermove", 10, 0);
    tracking.refresh();
    expect(session.onMove).toHaveBeenLastCalledWith(move);
    expect(session.onMove).toHaveBeenCalledTimes(2);
  });

  it("starts a held touch under the finger and stops the page scrolling meanwhile", () => {
    vi.useFakeTimers();
    blockTouchScroll(element);
    const scrolls = () => element.dispatchEvent(new Event("touchmove", { bubbles: true, cancelable: true }));

    const session = gesture();
    trackPointer(pointer(element, "pointerdown", 0, 0, "touch"), 4, session, 500);
    // a small drift while it holds
    pointer(document, "pointermove", 6, 0, "touch");
    expect(session.onStart).not.toHaveBeenCalled();
    expect(scrolls()).toBe(true);

    vi.advanceTimersByTime(500);
    expect(session.onStart).toHaveBeenCalledTimes(1);
    expect(session.onMove).toHaveBeenCalledTimes(1);
    expect(scrolls()).toBe(false);

    pointer(document, "pointerup", 6, 0, "touch");
    expect(scrolls()).toBe(true);
  });

  it("leaves a touch that moves before it holds to scroll the page", () => {
    vi.useFakeTimers();
    const session = gesture();
    const tracking = trackPointer(pointer(element, "pointerdown", 0, 0, "touch"), 4, session, 500);
    pointer(document, "pointermove", 0, 30, "touch");
    vi.advanceTimersByTime(500);
    expect(session.onStart).not.toHaveBeenCalled();
    expect(tracking.isTracking()).toBe(false);
  });
});
