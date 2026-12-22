import {
  useEffect,
  useRef,
  type DOMAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { blockTouchScroll, trackPointer, type PointerTracking } from "@weekwise/dnd";

import useCurrentRef from "./useCurrentRef";
import useRefWithInit from "./useRefWithInit";
import type { EventBase, PointerType, UseMoveParams } from "./useMove.types";

const modifiers = (e: EventBase): EventBase => ({
  shiftKey: e.shiftKey,
  metaKey: e.metaKey,
  ctrlKey: e.ctrlKey,
  altKey: e.altKey,
});

const pointerTypeOf = (e: PointerEvent) => (e.pointerType || "mouse") as PointerType;

/**
 * Follows a press on the element as a move: the pointer gesture of `@weekwise/dnd`
 * (`trackPointer`), and the arrow keys as one-step moves. The move starts once the pointer has
 * gone `distance` pixels, or, for a touch with `touchDelay`, once it has held still that long.
 * Escape or a cancelled pointer cancel it.
 */
export default function useMove<Element extends HTMLElement = HTMLElement>(params: UseMoveParams) {
  const paramsRef = useCurrentRef(params);

  const trackingRef = useRef<PointerTracking | null>(null);

  // an unmounted element no longer follows its pointer
  useEffect(() => () => trackingRef.current?.abort(), []);

  // made once: the handlers read the latest params from `paramsRef`
  return useRefWithInit(() => {
    const listeners: DOMAttributes<Element> = {};

    listeners.onPointerDown = (e: ReactPointerEvent) => {
      if (e.button !== 0 || trackingRef.current?.isTracking()) return;
      // the press is this element's: no text selection, no gesture of an outer element
      // (a pointer drag in `@weekwise/dnd` gives up a press that is prevented)
      e.stopPropagation();
      e.preventDefault();

      const down = e.nativeEvent;
      const pointerType = pointerTypeOf(down);
      const { distance = 0, touchDelay = 0 } = paramsRef.current;
      let prev = { clientX: down.clientX, clientY: down.clientY };

      trackingRef.current = trackPointer(
        down,
        distance,
        {
          onStart: () =>
            paramsRef.current.onMoveStart({
              type: "movestart",
              pointerType,
              clientX: down.clientX,
              clientY: down.clientY,
              ...modifiers(down),
            }) !== false,
          onMove: (move) => {
            const { clientX, clientY } = move;
            paramsRef.current.onMove({
              type: "move",
              pointerType,
              clientX,
              clientY,
              deltaX: clientX - prev.clientX,
              deltaY: clientY - prev.clientY,
              initialDeltaX: clientX - down.clientX,
              initialDeltaY: clientY - down.clientY,
              ...modifiers(move),
            });
            prev = { clientX, clientY };
          },
          onEnd: (up) => {
            paramsRef.current.onMoveEnd({
              type: "moveend",
              pointerType,
              clientX: up.clientX,
              clientY: up.clientY,
              ...modifiers(up),
            });
          },
          onCancel: () => paramsRef.current.onMoveCancel(),
        },
        touchDelay
      );
    };

    const moveByKey = (e: ReactKeyboardEvent, deltaX: number, deltaY: number) => {
      const { onMoveStart, onMove, onMoveEnd } = paramsRef.current;
      const base = { pointerType: "keyboard" as const, clientX: 0, clientY: 0, ...modifiers(e) };
      if (!onMoveStart({ type: "movestart", ...base })) return;
      onMove({ type: "move", ...base, deltaX, deltaY, initialDeltaX: deltaX, initialDeltaY: deltaY });
      onMoveEnd({ type: "moveend", ...base });
    };

    const KEY_DELTAS: Record<string, [number, number]> = {
      Left: [-1, 0],
      ArrowLeft: [-1, 0],
      Right: [1, 0],
      ArrowRight: [1, 0],
      Up: [0, -1],
      ArrowUp: [0, -1],
      Down: [0, 1],
      ArrowDown: [0, 1],
    };

    listeners.onKeyDown = (e) => {
      const delta = KEY_DELTAS[e.key];
      // an arrow pressed on an event inside is not one of the day around it
      if (!delta || e.target !== e.currentTarget) return;
      e.stopPropagation();
      e.preventDefault();
      moveByKey(e, ...delta);
    };

    // a touch that has held follows the finger instead of scrolling: the listener has to be on
    // the element before the touch starts, else iOS sends its moves as not cancelable
    const touch: { unblock: (() => void) | null } = { unblock: null };
    const ref = (node: Element | null) => {
      touch.unblock?.();
      touch.unblock = node ? blockTouchScroll(node) : null;
    };

    return { listeners, ref };
  }).current;
}
