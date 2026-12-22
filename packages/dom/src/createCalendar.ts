import { createCalendarBase } from "./createCalendarBase";
import type { CalendarBaseOptions, CalendarBaseViews, CalendarInstance, CalendarOptions } from "./types";
import { agendaView } from "./views/agendaView";
import { dayView } from "./views/dayView";
import { monthView } from "./views/monthView";
import { weekView } from "./views/weekView";
import { yearView } from "./views/yearView";

/** The views of `createCalendarBase` for the `views` of `createCalendar`. */
function toBaseViews<TValue, TDate>(views: CalendarOptions<TValue, TDate>["views"]): CalendarBaseViews<TValue, TDate> {
  return {
    day: dayView(views?.day),
    week: weekView(views?.week),
    month: monthView(views?.month),
    year: yearView(views?.year),
    agenda: agendaView(views?.agenda),
  };
}

/**
 * Renders a day/week/month/year/agenda calendar into `container`. `views` gives its views options. To offer
 * only some views, and have only their code in your bundle, use `createCalendarBase`.
 *
 * ```ts
 * const calendar = createCalendar(document.getElementById("calendar")!, {
 *   adapter: new DateFnsAdapter(),
 *   items: events,
 *   eventTimeFrameResolver: (e) => ({ start: e.start, end: e.end }),
 *   eventKeyResolver: (e) => e.id,
 *   renderEvent: (e) => e.title,
 *   onEventChange: (e, start, end) => calendar.update({ items: move(e, start, end) }),
 * });
 * ```
 */
export function createCalendar<TValue, TDate = Date>(
  container: HTMLElement,
  options: CalendarOptions<TValue, TDate>
): CalendarInstance<TValue, TDate> {
  const base = createCalendarBase<TValue, TDate>(container, { ...options, views: toBaseViews(options.views) });
  return {
    get element() {
      return base.element;
    },
    get view() {
      return base.view;
    },
    get viewValue() {
      return base.viewValue;
    },
    update(partial) {
      const { views, ...rest } = partial;
      const next: Partial<CalendarBaseOptions<TValue, TDate>> =
        "views" in partial ? { ...rest, views: toBaseViews(views) } : rest;
      base.update(next);
    },
    setView: (view) => base.setView(view),
    setViewValue: (date) => base.setViewValue(date),
    next: () => base.next(),
    prev: () => base.prev(),
    today: () => base.today(),
    destroy: () => base.destroy(),
  };
}
