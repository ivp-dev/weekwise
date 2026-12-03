import type { ButtonHTMLAttributes, HTMLAttributes } from "react";

import { useEventCallback } from "../../hooks";
import { cx, mergeCallbacks } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import type { CalendarView } from "../../Calendar.types";

import DateNavigator from "../date-navigator";
import NavBtn from "../nav-btn";

import styles from "./CalendarToolbar.module.css";

export type CalendarToolbarProps = HTMLAttributes<HTMLDivElement>;

export default function CalendarToolbar(props: CalendarToolbarProps) {
  const { goToday, changeView, view } = useCalendarContext();

  const rootProps = props;

  const viewTabProps: Record<CalendarView, ButtonHTMLAttributes<HTMLButtonElement>> = {
    day: {
      type: "button",
      ["aria-selected"]: view === "day",
      onClick: mergeCallbacks(undefined, () => changeView("day")),
      className: cx(styles.root__viewTab, { [styles.root__viewTab_isActive]: view === "day" }),
      children: "Day",
    },
    week: {
      type: "button",
      ["aria-selected"]: view === "week",
      onClick: mergeCallbacks(undefined, () => changeView("week")),
      className: cx(styles.root__viewTab, { [styles.root__viewTab_isActive]: view === "week" }),
      children: "Week",
    },
    month: {
      type: "button",
      ["aria-selected"]: view === "month",
      onClick: mergeCallbacks(undefined, () => changeView("month")),
      className: cx(styles.root__viewTab, {
        [styles.root__viewTab_isActive]: view === "month",
      }),
      children: "Month",
    },
  };

  const todayProps: ButtonHTMLAttributes<HTMLButtonElement> = {
    type: "button",
    onClick: useEventCallback(goToday),
    className: styles.root__today,
    children: "Today",
  };

  return (
    <div {...rootProps} className={cx(rootProps.className, styles.root)}>
      <div className={styles.root__navigationPane}>
        <NavBtn direction="backward" />
        <NavBtn direction="forward" />
        <button {...todayProps} />
      </div>

      <DateNavigator />

      <div className={styles.root__viewList}>
        <button {...viewTabProps.day} />
        <button {...viewTabProps.week} />
        <button {...viewTabProps.month} />
      </div>
    </div>
  );
}