import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DOMAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
  type SyntheticEvent,
} from "react";

import useGlobalListeners from "./useGlobalListeners";

import type { EventBase, MoveData, PointerCoordinates, PointerType, UseMoveParams } from "./useMove.types";

export default function useMove<Element extends HTMLElement = HTMLElement>(params: UseMoveParams) {
  const [{ state }] = useState<{ state: MoveData }>(() => ({
    state: {
      activePointId: null,
      clientX: 0,
      clientY: 0,
      initialClientX: 0,
      initialClientY: 0,
      isDistanceReached: false,
      holdTimer: null,
      isTouchActive: false,
    },
  }));

  const paramsRef = useRef(params);
  paramsRef.current = params;

  const { addGlobalListener, removeGlobalListener } = useGlobalListeners();

  useEffect(() => () => clearHold(state), [state]);

  const { listeners, ref } = useMemo(() => {
    const attr: DOMAttributes<Element> = {};

    const stopEvent = (e: SyntheticEvent) => {
      if ("stopPropagation" in e && "preventDefault" in e) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    const update = (coordinates: PointerCoordinates, pointerId?: number | null) => {
      const {
        current: { distance = 0, ...handlers },
      } = paramsRef;

      const { clientX, clientY } = coordinates;
      const { clientX: prevClientX, clientY: prevClientY } = state;

      // oxlint-disable-next-line react-hooks/immutability
      state.clientX = clientX;
      state.clientY = clientY;

      if (pointerId !== undefined) {
        state.activePointId = pointerId;
      }

      const getCommonEventData = (event: EventBase) => ({
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        clientX,
        clientY,
      });

      return {
        start(pointerType: PointerType, event: EventBase): boolean | void {
          state.initialClientX = clientX;
          state.initialClientY = clientY;
          state.isDistanceReached = distance === 0;

          return handlers.onMoveStart({
            type: "movestart",
            pointerType,
            ...getCommonEventData(event),
          });
        },
        move(pointerType: PointerType, event: EventBase, deltaX?: number, deltaY?: number) {
          const initialDeltaX = clientX - state.initialClientX;
          const initialDeltaY = clientY - state.initialClientY;

          if (!state.isDistanceReached && initialDeltaX ** 2 + initialDeltaY ** 2 >= distance ** 2) {
            state.isDistanceReached = true;
          }

          if (state.isDistanceReached) {
            handlers.onMove({
              type: "move",
              pointerType,
              deltaX: deltaX ?? clientX - prevClientX,
              deltaY: deltaY ?? clientY - prevClientY,
              initialDeltaX,
              initialDeltaY,
              ...getCommonEventData(event),
            });
          }
        },
        end(pointerType: PointerType, event: EventBase) {
          handlers.onMoveEnd({
            type: "moveend",
            pointerType,
            ...getCommonEventData(event),
          });
        },
      };
    };

    if (typeof PointerEvent === "undefined") {
      const onMouseMove = (e: MouseEvent) => {
        if (e.button === 0) {
          update(e).move("mouse", e);
        }
      };
      const onMouseUp = (e: MouseEvent) => {
        if (e.button === 0) {
          update(e).end("mouse", e);
        }
      };

      attr.onMouseDown = (e: ReactMouseEvent) => {
        if (e.button === 0) {
          if (update(e).start("mouse", e) !== false) {
            addGlobalListener(window, "mousemove", onMouseMove, false);
            addGlobalListener(window, "mouseup", onMouseUp, false);

            stopEvent(e);
          } else update(e, null);
        }
      };

      const onTouchMove = (e: TouchEvent) => {
        const touch = [...e.changedTouches].findIndex(({ identifier }) => identifier === state.activePointId);
        if (touch >= 0) {
          const trouchEvent = e.changedTouches[touch];
          // move
          update(trouchEvent).move("touch", e);
        }
      };
      const onTouchEnd = (e: TouchEvent) => {
        const touch = [...e.changedTouches].findIndex(({ identifier }) => identifier === state.activePointId);
        if (touch >= 0) {
          // end
          update(e.changedTouches[touch], null).end("touch", e);

          removeGlobalListener(window, "touchmove", onTouchMove, false);
          removeGlobalListener(window, "touchend", onTouchEnd);
          removeGlobalListener(window, "touchcancel", onTouchEnd);
        }
      };
      attr.onTouchStart = (e: ReactTouchEvent) => {
        if (e.changedTouches.length === 0 || state.activePointId !== null) {
          return;
        }

        const touch = e.changedTouches[0];

        if (update(touch, touch.identifier).start("touch", e) !== false) {
          addGlobalListener(window, "touchmove", onTouchMove, false);
          addGlobalListener(window, "touchend", onTouchEnd, false);
          addGlobalListener(window, "touchcancel", onTouchEnd, false);

          stopEvent(e);
        } else update(touch, null);
      };
    } else {
      const removePointerListeners = () => {
        removeGlobalListener(window, "pointermove", onPointerMove, false);
        removeGlobalListener(window, "pointerup", onPointerUp, false);
        removeGlobalListener(window, "pointercancel", onPointerUp, false);
      };

      // a touch that has not held still for `touchDelay` yet: drop it and let the page scroll
      const releaseHold = () => {
        clearHold(state);
        removePointerListeners();
        update(state, null);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerId !== state.activePointId) {
          return;
        }

        if (state.holdTimer !== null) {
          const deltaX = e.clientX - state.initialClientX;
          const deltaY = e.clientY - state.initialClientY;

          if (deltaX ** 2 + deltaY ** 2 > TOUCH_HOLD_TOLERANCE ** 2) {
            releaseHold();
          } else {
            update(e);
          }
          return;
        }

        const pointerType = (e.pointerType || "mouse") as PointerType;
        update(e).move(pointerType, e);
      };

      const onPointerUp = (e: PointerEvent) => {
        if (e.pointerId !== state.activePointId) {
          return;
        }

        // lifted, or taken by the browser to scroll, before the hold: no gesture
        if (state.holdTimer !== null) {
          releaseHold();
          return;
        }

        const pointerType = (e.pointerType || "mouse") as PointerType;

        // oxlint-disable-next-line react-hooks/immutability
        state.isTouchActive = false;
        update(e, null).end(pointerType, e);
        removePointerListeners();
      };

      const startPointer = (pointerType: PointerType, event: EventBase) => {
        if (update(state).start(pointerType, event) === false) {
          return false;
        }

        // oxlint-disable-next-line react-hooks/immutability
        state.isTouchActive = pointerType === "touch";
        return true;
      };

      attr.onPointerDown = (e: ReactPointerEvent) => {
        if (e.button !== 0 || state.activePointId !== null) {
          return;
        }

        const pointerType = (e.pointerType || "mouse") as PointerType;
        const { touchDelay = 0 } = paramsRef.current;

        update(e, e.pointerId);

        if (pointerType === "touch" && touchDelay > 0) {
          // until the hold the touch may still be a scroll: the gesture starts after `touchDelay`
          // oxlint-disable-next-line react-hooks/immutability
          state.initialClientX = e.clientX;
          state.initialClientY = e.clientY;

          const event = e.nativeEvent;
          state.holdTimer = setTimeout(() => {
            state.holdTimer = null;

            if (!startPointer(pointerType, event)) {
              releaseHold();
              return;
            }

            // the hold has taken: a short buzz where it is supported (not iOS Safari)
            if ("vibrate" in navigator) {
              navigator.vibrate(HOLD_VIBRATION);
            }
          }, touchDelay);
        } else if (!startPointer(pointerType, e)) {
          update(e, null);
          return;
        }

        addGlobalListener(window, "pointermove", onPointerMove, false);
        addGlobalListener(window, "pointerup", onPointerUp, false);
        addGlobalListener(window, "pointercancel", onPointerUp, false);

        stopEvent(e);
      };

      // a long press opens the context menu on Android: not during a touch gesture
      attr.onContextMenu = (e: ReactMouseEvent) => {
        if (state.holdTimer !== null || state.isTouchActive) {
          e.preventDefault();
        }
      };
    }

    const triggerKeyboardMove = (e: ReactKeyboardEvent, deltaX: number, deltaY: number) => {
      const { start, move, end } = update({ clientX: 0, clientY: 0 });
      if (start("keyboard", e)) {
        move("keyboard", e, deltaX, deltaY);
        end("keyboard", e);
      } else {
        update({ clientX: 0, clientY: 0 }, null);
      }
    };

    attr.onKeyDown = (e) => {
      switch (e.key) {
        case "Left":
        case "ArrowLeft":
          stopEvent(e);
          triggerKeyboardMove(e, -1, 0);
          break;
        case "Right":
        case "ArrowRight":
          stopEvent(e);
          triggerKeyboardMove(e, 1, 0);
          break;
        case "Up":
        case "ArrowUp":
          stopEvent(e);
          triggerKeyboardMove(e, 0, -1);
          break;
        case "Down":
        case "ArrowDown":
          stopEvent(e);
          triggerKeyboardMove(e, 0, 1);
          break;
      }
    };

    // a touch gesture follows the finger instead of scrolling: the listener has to be on the
    // element before the touch starts, else iOS sends its moves as not cancelable
    const preventTouchScroll = (e: Event) => {
      if (state.isTouchActive && e.cancelable) {
        e.preventDefault();
      }
    };

    const touch: { target: Element | null } = { target: null };
    const ref = (node: Element | null) => {
      if (touch.target) {
        removeGlobalListener(touch.target, "touchmove", preventTouchScroll);
      }

      touch.target = node;

      if (node) {
        addGlobalListener(node, "touchmove", preventTouchScroll, { passive: false });
      }
    };

    return { listeners: attr, ref };
  }, [addGlobalListener, removeGlobalListener, state]);

  return { listeners, ref };
}

/** Buzz when a touch hold starts a gesture, in milliseconds. */
const HOLD_VIBRATION = 10;

/** How far a touch may drift while it holds for `touchDelay`, in pixels. */
const TOUCH_HOLD_TOLERANCE = 10;

function clearHold(state: MoveData) {
  if (state.holdTimer !== null) {
    clearTimeout(state.holdTimer);
    state.holdTimer = null;
  }
}
