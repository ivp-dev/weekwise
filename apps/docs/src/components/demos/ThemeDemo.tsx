import { useState } from "react";
import type { CSSProperties } from "react";

import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";

const adapter = new DateFnsAdapter();

const THEMES = {
  Indigo: {},
  Teal: { "--ww-accent": "#0f766e", "--ww-accent-soft": "#e3f5f1", "--ww-today-bg": "#f6fbfa", "--ww-now": "#0f766e" },
  Ember: { "--ww-accent": "#c2410c", "--ww-accent-soft": "#fff1e6", "--ww-today-bg": "#fffaf5", "--ww-now": "#c2410c" },
  Square: { "--ww-radius": "0px", "--ww-surface": "#fff", "--ww-border": "#e4e4e7" },
};

type Theme = keyof typeof THEMES;

/** Theme variables set on a wrapper restyle everything inside it. */
export default function ThemeDemo() {
  const [theme, setTheme] = useState<Theme>("Teal");

  return (
    <>
      <DemoControls>
        {Object.keys(THEMES).map((name) => (
          <label key={name}>
            <input type="radio" name="theme" checked={name === theme} onChange={() => setTheme(name as Theme)} />{" "}
            {name}
          </label>
        ))}
      </DemoControls>
      <div style={THEMES[theme] as CSSProperties}>
        <DateLocalizationProvider adapter={adapter}>
          <DemoCalendar scrollable style={{ height: 480 }} />
        </DateLocalizationProvider>
      </div>
    </>
  );
}
