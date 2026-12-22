import type { AgendaViewOptions } from "@weekwise/core";

import AgendaView from "../components/agenda-view";

import type { AgendaViewDefinition } from "./types";

/** The agenda view, from its options; its period is among the days the calendar shows. */
function AgendaViewOfOptions({ options }: { options: AgendaViewOptions }) {
  return <AgendaView emptyDays={options.emptyDays} />;
}

/**
 * The agenda view, for the `views` of `CalendarBase`: the events of a month, or of a week with
 * `period: "week"`, as a list day by day. Days without events are left out, but for today;
 * `emptyDays` lists them too.
 */
export function agendaView(options: AgendaViewOptions = {}): AgendaViewDefinition {
  return { name: "agenda", options, component: AgendaViewOfOptions };
}
