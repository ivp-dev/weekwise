import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import useMove from "../src/hooks/useMove";

const TOUCH_DELAY = 500;

function setup() {
  const onMoveStart = vi.fn();
  const onMove = vi.fn();
  const onMoveEnd = vi.fn();
  const onMoveCancel = vi.fn();

  function Target() {
    const { listeners, ref } = useMove({ touchDelay: TOUCH_DELAY, onMoveStart, onMove, onMoveEnd, onMoveCancel });
    return <div data-testid="target" ref={ref} {...listeners} />;
  }

  const { getByTestId } = render(<Target />);
  return { target: getByTestId("target"), onMoveStart, onMove, onMoveEnd, onMoveCancel };
}

function pointer(target: EventTarget, type: string, pointerType: string, clientX: number, clientY: number) {
  act(() => {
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
  });
}

/** Dispatches a cancelable `touchmove` on `target`: whether the page would scroll under it. */
function touchMoveScrolls(target: EventTarget) {
  const event = new Event("touchmove", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return !event.defaultPrevented;
}

describe("useMove touchDelay", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts a touch after it holds for touchDelay, then follows it", () => {
    const { target, onMoveStart, onMove, onMoveEnd } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY - 1);
    });
    expect(onMoveStart).not.toHaveBeenCalled();
    expect(touchMoveScrolls(target)).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onMoveStart).toHaveBeenCalledWith(expect.objectContaining({ pointerType: "touch", clientY: 100 }));
    expect(touchMoveScrolls(target)).toBe(false);

    pointer(document, "pointermove", "touch", 100, 180);
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ clientY: 180, initialDeltaY: 80 }));

    pointer(document, "pointerup", "touch", 100, 180);
    expect(onMoveEnd).toHaveBeenCalledTimes(1);
    expect(touchMoveScrolls(target)).toBe(true);
  });

  it("drops a touch that moves before the hold: the page scrolls", () => {
    const { target, onMoveStart, onMove, onMoveEnd } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(document, "pointermove", "touch", 100, 140);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });
    pointer(document, "pointerup", "touch", 100, 140);

    expect(onMoveStart).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
    expect(onMoveEnd).not.toHaveBeenCalled();
  });

  it("keeps a touch that drifts within the tolerance while it holds", () => {
    const { target, onMoveStart, onMove } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(document, "pointermove", "touch", 103, 104);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });

    expect(onMoveStart).toHaveBeenCalledWith(expect.objectContaining({ clientX: 100, clientY: 100 }));
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ clientX: 103, clientY: 104, initialDeltaY: 4 }));
  });

  it("ignores a touch lifted or cancelled before the hold", () => {
    const { target, onMoveStart, onMoveEnd } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(document, "pointerup", "touch", 100, 100);
    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(document, "pointercancel", "touch", 100, 100);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });

    expect(onMoveStart).not.toHaveBeenCalled();
    expect(onMoveEnd).not.toHaveBeenCalled();
  });

  it("starts a mouse once it moves; a click is no move", () => {
    const { target, onMoveStart, onMove, onMoveEnd } = setup();

    pointer(target, "pointerdown", "mouse", 100, 100);
    pointer(document, "pointerup", "mouse", 100, 100);
    expect(onMoveStart).not.toHaveBeenCalled();

    pointer(target, "pointerdown", "mouse", 100, 100);
    pointer(document, "pointermove", "mouse", 110, 100);
    expect(onMoveStart).toHaveBeenCalledWith(expect.objectContaining({ pointerType: "mouse", clientX: 100 }));
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ deltaX: 10, initialDeltaX: 10 }));

    pointer(document, "pointerup", "mouse", 110, 100);
    expect(onMoveEnd).toHaveBeenCalledWith(expect.objectContaining({ clientX: 110 }));
  });

  it("cancels a move on Escape or a cancelled pointer, without an end", () => {
    const { target, onMoveEnd, onMoveCancel } = setup();

    pointer(target, "pointerdown", "mouse", 100, 100);
    pointer(document, "pointermove", "mouse", 110, 100);
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onMoveCancel).toHaveBeenCalledTimes(1);

    pointer(target, "pointerdown", "mouse", 100, 100);
    pointer(document, "pointermove", "mouse", 110, 100);
    pointer(document, "pointercancel", "mouse", 110, 100);
    expect(onMoveCancel).toHaveBeenCalledTimes(2);
    expect(onMoveEnd).not.toHaveBeenCalled();
  });

  it("takes the press: an outer gesture gives it up", () => {
    const { target } = setup();
    const down = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, button: 0 });
    act(() => {
      target.dispatchEvent(down);
    });
    expect(down.defaultPrevented).toBe(true);
    pointer(document, "pointerup", "mouse", 0, 0);
  });
});
