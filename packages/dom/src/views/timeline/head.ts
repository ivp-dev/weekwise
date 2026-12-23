import { getDayLabel, getDayTarget, type ColumnResource } from "@weekwise/core";

import { h } from "../../dom";
import type { ViewContext } from "../context";
import type { TimelineModel } from "./model";

/** The columns a heading is over, from `column`. */
type HeadingPlace = { column: number; span: number };

/** The name of the resource of a column, as its heading shows it. */
export const resourceTitleOf = (ctx: ViewContext, resource: ColumnResource) =>
  ctx.resources.find(({ id }) => id === resource)?.title ?? ctx.messages.noResource;

/** The headings of the timeline's columns: the days and, with resources, a row of them over or under the days. */
export function renderTimelineHead(ctx: ViewContext, { days, columns, columnGroups, todayIndex }: TimelineModel) {
  const { dateUtils, resourceOrder } = ctx;
  const dayTarget = getDayTarget(ctx.views, ctx.view);

  /** The heading of a day; over its resources, it stays in sight while they scroll. */
  const renderDay = (dayIndex: number, place?: HeadingPlace) => {
    const day = days[dayIndex];
    const isToday = dayIndex === todayIndex;
    const weekDay = dateUtils.weekDayShortName(dateUtils.getWeekDay(day));
    const content = [
      h("span", { class: "ww-dayweek__day-number" }, dateUtils.getMonthDay(day)),
      " ",
      h(
        "span",
        { class: "ww-dayweek__day-label" },
        h("span", { class: "ww-dayweek__day-name" }, weekDay),
        " ",
        isToday && h("span", { class: "ww-dayweek__day-today" }, ctx.messages.today)
      ),
    ];
    return h(
      // a day of the week opens in the day view
      dayTarget ? "button" : "div",
      {
        class: place ? "ww-dayweek__day-header ww-dayweek__day-header--group" : "ww-dayweek__day-header",
        "data-today": isToday,
        ...(place && { style: gridColumnOf(place) }),
        ...(dayTarget && {
          type: "button",
          "aria-label": getDayLabel(dateUtils, day, [weekDay, isToday && ctx.messages.today]),
          "aria-current": isToday ? "date" : undefined,
          onclick: () => ctx.openView(dayTarget, day),
        }),
      },
      place ? h("span", { class: "ww-dayweek__group-label" }, content) : content
    );
  };

  const renderResource = (resource: ColumnResource, place: HeadingPlace) => {
    const title = resourceTitleOf(ctx, resource);
    return h(
      "div",
      {
        class: "ww-dayweek__resource",
        "data-group": resourceOrder === "byResource",
        "data-today": resourceOrder === "byDay" && columns[place.column].dayIndex === todayIndex,
        title,
        style: gridColumnOf(place),
      },
      h("span", { class: "ww-dayweek__resource-title" }, title)
    );
  };

  return h(
    "div",
    { class: "ww-dayweek__head" },
    h("div", { class: "ww-dayweek__corner" }),
    // with resources, two rows: the days over their resources, or the resources over their days
    resourceOrder === "byDay"
      ? [
          ...columnGroups.map((group) => renderDay(group.dayIndex, group)),
          ...columns.map(({ resource }, column) => renderResource(resource, { column, span: 1 })),
        ]
      : [
          ...columnGroups.map((group) => renderResource(group.resource, group)),
          ...columns.map(({ dayIndex }) => renderDay(dayIndex)),
        ]
  );
}

/** Grid lines count from 1, and the first column is the hours'. */
const gridColumnOf = ({ column, span }: HeadingPlace) => ({ "grid-column": `${column + 2} / span ${span}` });
