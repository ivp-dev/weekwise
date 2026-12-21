import type { SidebarDefinition, SidebarOptions } from "../types";
import { mountSidebar } from "./sidebarPanel";

/**
 * The sidebar, for the `sidebar` option: a month to pick a date in, and your content around it.
 * Without it the calendar has none, and its code stays out of your bundle.
 *
 * ```ts
 * createCalendar(element, {
 *   …,
 *   sidebar: sidebar({ mode: "offcanvas", renderContent: () => calendarsList }),
 * });
 * ```
 */
export function sidebar(options: SidebarOptions = {}): SidebarDefinition {
  return { options, mount: mountSidebar };
}
