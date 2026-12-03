export type UseControlledParams<T = unknown> = {
  /**
   * The controlled value.
   */
  controlled?: T | undefined;
  /**
   * The default value when uncontrolled.
   */
  default?: T | undefined;
};

export type UseControlledWithInitialParams<T = unknown> = UseControlledParams<T> & {
  /**
   * The initial value when uncontrolled.
   */
  initialState: T;
};
