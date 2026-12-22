import type { AgendaViewOptions } from "@weekwise/core";

import type { AgendaViewDefinition } from "../types";
import { renderAgendaView } from "./agenda";

/**
 * The agenda view, for the `views` of `createCalendarBase`: the events of a month, or of a week with
 * `period: "week"`, as a list day by day. Days without events are left out, but for today;
 * `emptyDays` lists them too.
 */
export function agendaView(options: AgendaViewOptions = {}): AgendaViewDefinition {
  return { name: "agenda", options, render: (ctx) => renderAgendaView(ctx, options) };
}
