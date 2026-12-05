import type { ButtonHTMLAttributes } from "react";

import ChevronIcon from "../../icons/chevron";
import { useEventCallback } from "../../hooks";
import { cx, mergeCallbacks } from "@weekwise/core";

import { useCalendarContext } from "../../contexts/CalendarContext";
import { useMessages } from "../../date-localization";

import styles from "./NavBtn.module.css";

export type NavBtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  direction?: "forward" | "backward";
};

export default function NavBtn({
  direction = "forward",
  type = "button",
  onClick,
  className,
  children,
  ...props
}: NavBtnProps) {
  const { goForward, goBackward } = useCalendarContext();
  const messages = useMessages();

  const handleClick = useEventCallback(
    mergeCallbacks(onClick, () => {
      if (direction === "forward") {
        goForward();
      } else if (direction === "backward") {
        goBackward();
      }
    })
  );

  return (
    <button
      type={type}
      aria-label={direction === "forward" ? messages.next : messages.previous}
      {...props}
      onClick={handleClick}
      className={cx(className, styles.root)}
    >
      {children ?? (
        <ChevronIcon
          className={cx(styles.root__icon, {
            [styles.root__icon_backward]: direction === "backward",
            [styles.root__icon_forward]: direction === "forward",
          })}
        />
      )}
    </button>
  );
}
