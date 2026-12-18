import type { RegisterDragSourceOptions } from "./types";

/**
 * What moves a drag source: the browser's drag and drop, or pointer events. The store picks one
 * by its `input` option; drop targets and the root element are the same for both.
 */
export interface DragInput {
  /** Whether drag sources are `draggable`: a pointer source must not start a native drag too. */
  readonly draggable: boolean;
  /** Runs when a root element is registered. */
  prepareRoot(): void;
  /** Registers `element` as a drag source; returns a function that unregisters it. */
  registerDragSource(element: HTMLElement, options: RegisterDragSourceOptions): () => void;
}
