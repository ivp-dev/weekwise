import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import useMove from "../src/hooks/useMove";

const TOUCH_DELAY = 500;

function setup() {
  const onMoveStart = vi.fn();
  const onMove = vi.fn();
  const onMoveEnd = vi.fn();

  function Target() {
    const { listeners, ref } = useMove({ touchDelay: TOUCH_DELAY, onMoveStart, onMove, onMoveEnd });
    return <div data-testid="target" ref={ref} {...listeners} />;
  }

  const { getByTestId } = render(<Target />);
  return { target: getByTestId("target"), onMoveStart, onMove, onMoveEnd };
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

    pointer(window, "pointermove", "touch", 100, 180);
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ clientY: 180, initialDeltaY: 80 }));

    pointer(window, "pointerup", "touch", 100, 180);
    expect(onMoveEnd).toHaveBeenCalledTimes(1);
    expect(touchMoveScrolls(target)).toBe(true);
  });

  it("drops a touch that moves before the hold: the page scrolls", () => {
    const { target, onMoveStart, onMove, onMoveEnd } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(window, "pointermove", "touch", 100, 140);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });
    pointer(window, "pointerup", "touch", 100, 140);

    expect(onMoveStart).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
    expect(onMoveEnd).not.toHaveBeenCalled();
  });

  it("keeps a touch that drifts within the tolerance while it holds", () => {
    const { target, onMoveStart } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(window, "pointermove", "touch", 103, 104);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });

    expect(onMoveStart).toHaveBeenCalledWith(expect.objectContaining({ clientX: 103, clientY: 104 }));
  });

  it("ignores a touch lifted or cancelled before the hold", () => {
    const { target, onMoveStart, onMoveEnd } = setup();

    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(window, "pointerup", "touch", 100, 100);
    pointer(target, "pointerdown", "touch", 100, 100);
    pointer(window, "pointercancel", "touch", 100, 100);
    act(() => {
      vi.advanceTimersByTime(TOUCH_DELAY);
    });

    expect(onMoveStart).not.toHaveBeenCalled();
    expect(onMoveEnd).not.toHaveBeenCalled();
  });

  it("starts a mouse at once", () => {
    const { target, onMoveStart, onMoveEnd } = setup();

    pointer(target, "pointerdown", "mouse", 100, 100);
    expect(onMoveStart).toHaveBeenCalledWith(expect.objectContaining({ pointerType: "mouse" }));

    pointer(window, "pointerup", "mouse", 100, 100);
    expect(onMoveEnd).toHaveBeenCalledTimes(1);
  });
});
