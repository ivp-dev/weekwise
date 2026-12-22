/**
 * Theme custom properties of the calendar. Elements rendered outside the calendar
 * (date picker, drag ghost, pointer preview) copy them from the calendar's root,
 * since they do not inherit them from `document.body`. `color-scheme` comes too: the
 * colours follow it (light or dark), and a calendar can set its own apart from the page.
 */
export const THEME_PROPERTIES = [
  "--ww-accent",
  "--ww-accent-soft",
  "--ww-focus",
  "--ww-now",
  "--ww-border",
  "--ww-border-soft",
  "--ww-muted",
  "--ww-text",
  "--ww-bg",
  "--ww-bg-muted",
  "--ww-bg-blocked",
  "--ww-bg-blocked-stripe",
  "--ww-surface",
  "--ww-control-border",
  "--ww-today-bg",
  "--ww-event-bg",
  "--ww-event-border",
  "--ww-event-text",
  "--ww-event-dot",
  "--ww-all-day-bg",
  "--ww-all-day-text",
  "--ww-spotlight",
  "--ww-preview-bg",
  "--ww-preview-text",
  "--ww-radius",
  "font-family",
  "color-scheme",
] as const;

/**
 * The class of the calendar's own event card: a row, a bar or a block by where the event is. An
 * element of the page's from `renderEvent` takes its look with it.
 */
export const EVENT_CARD_CLASS = "ww-event-card";
