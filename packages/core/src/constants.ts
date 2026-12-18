export const emptyArray: readonly never[] = [];
export const emptyObject: Record<string, never> = {};

/**
 * How long a touch holds still before it creates, moves or stretches an event, in milliseconds:
 * a long press, as in mobile calendars. A touch that moves earlier scrolls the calendar.
 */
export const TOUCH_HOLD_DELAY = 500;

/** How far a touch may drift while it holds for the touch delay, in pixels: farther, it scrolls. */
export const TOUCH_HOLD_TOLERANCE = 10;

/** How long the device buzzes when a touch hold starts a gesture, in milliseconds. */
export const HOLD_VIBRATION = 10;
