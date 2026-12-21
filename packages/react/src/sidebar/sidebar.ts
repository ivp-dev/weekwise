import Sidebar from "../components/sidebar";

import type { SidebarDefinition, SidebarOptions } from "./types";

/**
 * The sidebar, for the `sidebar` prop: a date picker, and your content around it.
 * Without it the calendar has none, and its code stays out of your bundle.
 *
 * ```tsx
 * <Calendar
 *   sidebar={sidebar({
 *     mode: "offcanvas",
 *     render: ({ children }) => (
 *       <>
 *         {children}
 *         <CalendarList />
 *       </>
 *     ),
 *   })}
 *   …
 * />
 * ```
 */
export function sidebar(options: SidebarOptions = {}): SidebarDefinition {
  return { options, component: Sidebar };
}
