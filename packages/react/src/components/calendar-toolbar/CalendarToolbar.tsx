import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

import { useEventCallback, useTabsFit } from "../../hooks";
import { cx } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useMessages } from "../../date-localization";
import useViewName from "../../hooks/useViewName";
import type { CalendarView } from "../../Calendar.types";

import DateNavigator from "../date-navigator";
import NavBtn from "../nav-btn";
import ViewSelect from "../view-select";

import styles from "./CalendarToolbar.module.css";

export type CalendarToolbarProps = HTMLAttributes<HTMLDivElement> & {
  /** In place of the date navigator: see `renderDateNavigator` of the calendar. */
  renderDateNavigator?: () => ReactNode;
};

export default function CalendarToolbar({
  // oxlint-disable-next-line react/no-object-type-as-default-prop
  renderDateNavigator = () => <DateNavigator />,
  ...props
}: CalendarToolbarProps) {
  const { goToday, changeView, view, views } = useCalendarContext();
  const messages = useMessages();
  const getName = useViewName();

  const rootProps = props;

  // The tabs give way to the view list where they do not fit in the line, whatever the layout
  // size: how wide they and the heading are depends on the language and the period.
  const { fit: tabsFit, toolbarRef, tabsRef, selectRef } = useTabsFit();

  const viewTabProps = (tab: CalendarView): ButtonHTMLAttributes<HTMLButtonElement> => ({
    type: "button",
    "aria-pressed": view === tab,
    onClick: () => changeView(tab),
    className: cx(styles.root__viewTab, { [styles.root__viewTab_isActive]: view === tab }),
    children: getName(tab),
  });

  const todayProps: ButtonHTMLAttributes<HTMLButtonElement> = {
    type: "button",
    onClick: useEventCallback(goToday),
    className: styles.root__today,
    children: messages.today,
  };

  return (
    <div
      {...rootProps}
      ref={toolbarRef}
      className={cx(rootProps.className, styles.root, { [styles.root_isTabsCollapsed]: !tabsFit })}
    >
      {renderDateNavigator()}

      <div className={styles.root__navigationPane} role="group">
        <NavBtn direction="backward" />
        <button {...todayProps} />
        <NavBtn direction="forward" />
      </div>

      {/* a single view needs no switch */}
      {views.length > 1 && (
        <>
          <div ref={tabsRef} className={styles.root__viewList} role="group" aria-label={messages.chooseView}>
            {views.map((tab) => (
              <button key={tab} {...viewTabProps(tab)} />
            ))}
          </div>

          {/* in place of the tabs in a narrow calendar, or where they do not fit */}
          <div ref={selectRef} className={styles.root__viewSelect}>
            <ViewSelect />
          </div>
        </>
      )}
    </div>
  );
}
