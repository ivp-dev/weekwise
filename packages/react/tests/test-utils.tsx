import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../src/date-localization";

export function renderWithLocalization(ui: ReactElement): RenderResult {
  return render(<DateLocalizationProvider adapter={DateFnsAdapter}>{ui}</DateLocalizationProvider>);
}

export function LocalizationWrapper({ children }: { children: ReactNode }) {
  return <DateLocalizationProvider adapter={DateFnsAdapter}>{children}</DateLocalizationProvider>;
}
/** Dispatches a primary pointer event of the left button, as the calendar's pointer drags read it. */
export function firePointer(target: EventTarget, type: string, clientX = 0, clientY = 0) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX,
      clientY,
    })
  );
}

/** The drag source element (an event, or a part of one) whose text includes `text`. */
export function getDragSource(container: HTMLElement, text: string): HTMLElement {
  const source = [...container.querySelectorAll<HTMLElement>("[data-drag-source]")].find((element) =>
    element.textContent?.includes(text)
  );
  if (!source) throw new Error(`No drag source with "${text}"`);
  return source;
}
