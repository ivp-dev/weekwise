export const emptyArray: readonly never[] = [];
export const emptyObject: Record<string, never> = {};

/**
 * How long a touch holds still before it creates, moves or stretches an event, in milliseconds:
 * a long press, as in mobile calendars. A touch that moves earlier scrolls the calendar.
 */
export const TOUCH_HOLD_DELAY = 500;
