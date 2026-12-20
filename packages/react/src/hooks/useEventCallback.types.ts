/** Any function: `never[]` takes functions of every parameter list. */
export type AnyFunction = (...args: never[]) => unknown;

export type Stable<T extends AnyFunction> = {
  /** The next value for callback */
  next: T | undefined;
  /** The function to be called by trampoline. This must fail during the initial render phase. */
  callback: T | undefined;
  trampoline: T;
  effect: () => void;
};
