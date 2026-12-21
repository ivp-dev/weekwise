import Sidebar from "../components/sidebar";

import type { SidebarDefinition, SidebarOptions } from "./types";

/**
 * The sidebar, for the `sidebar` prop: a month to pick a date in, and your content around it.
 * Without it the calendar has none, and its code stays out of your bundle.
 *
 * ```tsx
 * <Calendar sidebar={sidebar({ mode: "offcanvas", renderContent: () => <CalendarList /> })} … />
 * ```
 */
export function sidebar(options: SidebarOptions = {}): SidebarDefinition {
  return { options, component: Sidebar };
}
