import useRefWithInit from "./useRefWithInit";

export interface RefList<T> {
  /** The mounted elements by index; an unmounted one is `null`. Read it in handlers, not in render. */
  readonly elements: { readonly current: readonly (T | null)[] };
  /** A callback ref that keeps the element at `index`, the same function for an index every render. */
  refAt: (index: number) => (node: T | null) => void;
}

/**
 * Refs to the elements of a rendered list: `<div ref={refAt(index)} />` for each item, then
 * `elements.current[index]` in an event handler.
 */
export default function useRefList<T extends Element>(): RefList<T> {
  return useRefWithInit(createRefList<T>).current;
}

function createRefList<T>(): RefList<T> {
  const elements: (T | null)[] = [];
  const refs = new Map<number, (node: T | null) => void>();

  return {
    elements: { current: elements },
    refAt(index) {
      let ref = refs.get(index);

      if (!ref) {
        ref = (node) => {
          elements[index] = node;
        };
        refs.set(index, ref);
      }

      return ref;
    },
  };
}
