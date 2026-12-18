/** A value that changes by patches and tells its listeners. */
export type Store<T> = {
  getState: () => T;
  setState: (patch: T | Partial<T> | ((state: T) => T | Partial<T>)) => void;
  getInitialState: () => T;
  subscribe: (listener: (state: T, prevState: T) => void) => () => void;
};

/**
 * Creates a store whose state is made by `init`, which gets the store's own `getState` and
 * `setState`. Each change makes a new state object, merged from the patch, and calls every
 * listener with the new and the previous state.
 */
export function createStore<T extends object>(
  init: (getState: () => T, setState: Store<T>["setState"]) => T
): Store<T> {
  let state: T;
  const listeners = new Set<(state: T, prevState: T) => void>();

  const getState = () => state;
  const setState: Store<T>["setState"] = (patch) => {
    const next = typeof patch === "function" ? patch(state) : patch;
    if (Object.is(next, state)) return;
    const prevState = state;
    state = Object.assign({}, state, next);
    listeners.forEach((listener) => listener(state, prevState));
  };

  state = init(getState, setState);
  const initialState = state;

  return {
    getState,
    setState,
    getInitialState: () => initialState,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
