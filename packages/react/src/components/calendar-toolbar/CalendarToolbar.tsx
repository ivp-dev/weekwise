import type { ButtonHTMLAttributes, HTMLAttributes } from "react";

import { useEventCallback } from "../../hooks";
import { cx } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useMessages } from "../../date-localization";
import type { CalendarView } from "../../Calendar.types";

import MenuIcon from "../../icons/menu";
import DateNavigator from "../date-navigator";
import NavBtn from "../nav-btn";
import ViewSelect from "../view-select";

import styles from "./CalendarToolbar.module.css";

export type CalendarToolbarProps = HTMLAttributes<HTMLDivElement>;

export default function CalendarToolbar(props: CalendarToolbarProps) {
  const { goToday, changeView, view, views, sidebar } = useCalendarContext();
  const messages = useMessages();

  const rootProps = props;

  const viewTabProps = (tab: CalendarView): ButtonHTMLAttributes<HTMLButtonElement> => ({
    type: "button",
    ["aria-selected"]: view === tab,
    onClick: () => changeView(tab),
    className: cx(styles.root__viewTab, { [styles.root__viewTab_isActive]: view === tab }),
    children: messages[tab],
  });

  const todayProps: ButtonHTMLAttributes<HTMLButtonElement> = {
    type: "button",
    onClick: useEventCallback(goToday),
    className: styles.root__today,
    children: messages.today,
  };

  return (
    <div {...rootProps} className={cx(rootProps.className, styles.root)}>
      {/* slides the sidebar in, when it is not always shown */}
      {sidebar?.mode === "offcanvas" && (
        <button
          ref={sidebar.toggleRef}
          type="button"
          aria-label={messages.sidebar}
          aria-controls={sidebar.id}
          aria-expanded={sidebar.open}
          onClick={() => sidebar.setOpen(!sidebar.open)}
          className={styles.root__sidebar}
        >
          <MenuIcon aria-hidden="true" />
        </button>
      )}
      <DateNavigator />

      <div className={styles.root__navigationPane} role="group">
        <NavBtn direction="backward" />
        <button {...todayProps} />
        <NavBtn direction="forward" />
      </div>

      {/* a single view needs no switch */}
      {views.length > 1 && (
        <>
          <div className={styles.root__viewList}>
            {views.map((tab) => (
              <button key={tab} {...viewTabProps(tab)} />
            ))}
          </div>

          {/* in place of the tabs in a narrow calendar */}
          <div className={styles.root__viewSelect}>
            <ViewSelect />
          </div>
        </>
      )}
    </div>
  );
}
