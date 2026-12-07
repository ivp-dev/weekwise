import { useState } from "react";

import { de } from "date-fns/locale/de";
import { enGB } from "date-fns/locale/en-GB";
import { enUS } from "date-fns/locale/en-US";
import { fr } from "date-fns/locale/fr";
import { ja } from "date-fns/locale/ja";
import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";

const ADAPTERS = {
  "English (UK)": new DateFnsAdapter({ locale: enGB }),
  "English (US)": new DateFnsAdapter({ locale: enUS }),
  Deutsch: new DateFnsAdapter({ locale: de }),
  Français: new DateFnsAdapter({ locale: fr }),
  日本語: new DateFnsAdapter({ locale: ja }),
};

type Language = keyof typeof ADAPTERS;

/** One setting, the adapter's locale, localizes names, formats, the first weekday and the toolbar. */
export default function LocaleDemo() {
  const [language, setLanguage] = useState<Language>("English (US)");

  return (
    <>
      <DemoControls>
        <label>
          Language{" "}
          <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            {Object.keys(ADAPTERS).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </DemoControls>
      <DateLocalizationProvider adapter={ADAPTERS[language]}>
        <DemoCalendar scrollable style={{ height: 520 }} />
      </DateLocalizationProvider>
    </>
  );
}
