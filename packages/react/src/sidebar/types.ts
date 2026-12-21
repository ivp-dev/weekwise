import type { ComponentType, ReactNode } from "react";

/** What the sidebar's content can do: close a sidebar that slides in, e.g. from a button of yours. */
export interface SidebarActions {
  close(): void;
}

/** Options of the sidebar: see `sidebar()`. */
export interface SidebarOptions {
  /**
   * `"static"`: always shown beside the calendar. `"offcanvas"`: slides in over the calendar from a
   * button at the start of the toolbar, and closes on Escape, a press beside it or a date picked.
   * Defaults to `"static"`.
   */
  mode?: "static" | "offcanvas";
  /** Shown, when it slides in: controlled, with `onOpenChange`. */
  open?: boolean;
  /** Shown at first, when it slides in and `open` is not given. Defaults to `false`. */
  defaultOpen?: boolean;
  /** A sidebar that slides in was opened or closed. */
  onOpenChange?: (open: boolean) => void;
  /** Shows the month to pick a date in. Defaults to `true`. */
  datePicker?: boolean;
  /** Your content above the month, e.g. a button to add an event. */
  renderHeader?: (sidebar: SidebarActions) => ReactNode;
  /** Your content under the month, e.g. a list of calendars. */
  renderContent?: (sidebar: SidebarActions) => ReactNode;
}

/** The sidebar of the calendar, made by `sidebar()`; the component is not for you to call. */
export interface SidebarDefinition {
  readonly options: SidebarOptions;
  readonly component: ComponentType<{ options: SidebarOptions }>;
}
