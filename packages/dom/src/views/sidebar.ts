import type { SidebarDefinition, SidebarOptions } from "../types";
import { mountSidebar } from "./sidebarPanel";

/**
 * The sidebar, for the `sidebar` option: a date picker, and your content around it.
 * Without it the calendar has none, and its code stays out of your bundle.
 *
 * ```ts
 * createCalendar(element, {
 *   …,
 *   sidebar: sidebar({
 *     mode: "offcanvas",
 *     render: ({ children }) => {
 *       const content = document.createDocumentFragment();
 *       content.append(children, calendarList);
 *       return content;
 *     },
 *   }),
 * });
 * ```
 */
export function sidebar(options: SidebarOptions = {}): SidebarDefinition {
  return { options, mount: mountSidebar };
}
