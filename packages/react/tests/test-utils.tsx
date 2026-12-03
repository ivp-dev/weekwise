import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DateLocalizationProvider } from "../src/date-localization";

export function renderWithLocalization(ui: ReactElement): RenderResult {
  return render(
    <DateLocalizationProvider adapter={DateFnsAdapter}>{ui}</DateLocalizationProvider>
  );
}

export function LocalizationWrapper({ children }: { children: ReactNode }) {
  return (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      {children}
    </DateLocalizationProvider>
  );
}