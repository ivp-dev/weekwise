import type { RegisterDragSourceOptions } from "./types";

export type Listeners = { [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void };

/**
 * Adds the `bubble` listeners and the `capture` listeners (in the capture phase) to the element,
 * and returns a function that removes them all.
 */
export function listen(element: HTMLElement, bubble: Listeners, capture: Listeners = {}): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  for (const [listeners, useCapture] of [
    [capture, true],
    [bubble, false],
  ] as const) {
    for (const [type, listener] of Object.entries(listeners)) {
      element.addEventListener(type, listener as EventListener, { capture: useCapture, signal });
    }
  }

  return () => controller.abort();
}

/**
 * The element a drag starts from, for an event at `target` in a registered source: the source
 * itself, or with `selector` the closest element in it that matches, if any.
 */
export function sourceOf(
  element: HTMLElement,
  options: RegisterDragSourceOptions,
  target: EventTarget | null
): HTMLElement | null {
  if (options.selector === undefined) return element;
  const match = target instanceof Element ? target.closest(options.selector) : null;
  return match instanceof HTMLElement && match !== element && element.contains(match) ? match : null;
}

export function preventDefault(e: Event) {
  e.preventDefault();
}
