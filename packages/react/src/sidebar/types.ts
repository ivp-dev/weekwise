import type { ComponentType, ReactNode } from "react";

/** What `render` of the sidebar gets: the date picker, to place among your content, and `close`. */
export interface SidebarRenderProps {
  /** The date picker. Leave it out to have none. */
  children: ReactNode;
  /** Closes a sidebar that slides in, e.g. from a button of yours. */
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
  /**
   * The sidebar's content: `children` is the date picker, placed where you like among yours, e.g. a
   * button to add an event above it and a list of calendars under it. Defaults to the date picker alone.
   */
  render?: (props: SidebarRenderProps) => ReactNode;
}

/** The sidebar of the calendar, made by `sidebar()`; the component is not for you to call. */
export interface SidebarDefinition {
  readonly options: SidebarOptions;
  readonly component: ComponentType<{ options: SidebarOptions }>;
}
