import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { DateLocalizationAdapter, DateLocalizationProvider } from "../src/date-localization";

export function renderWithLocalization(ui: ReactElement): RenderResult {
  return render(
    <DateLocalizationProvider adapter={DateLocalizationAdapter}>{ui}</DateLocalizationProvider>
  );
}

export function LocalizationWrapper({ children }: { children: ReactNode }) {
  return (
    <DateLocalizationProvider adapter={DateLocalizationAdapter}>
      {children}
    </DateLocalizationProvider>
  );
}