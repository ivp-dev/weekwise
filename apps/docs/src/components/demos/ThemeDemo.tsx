import { useState } from "react";
import type { CSSProperties } from "react";

import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";
import "@weekwise/react/themes/fjord.css";
import "@weekwise/react/themes/paper.css";
import "@weekwise/react/themes/midnight.css";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";

const adapter = new DateFnsAdapter();

/** The ready themes are a class; anything else is `--ww-*` variables, here on the same wrapper. */
const THEMES: Record<string, { className?: string; style?: CSSProperties }> = {
  Indigo: {},
  Fjord: { className: "ww-theme-fjord" },
  Paper: { className: "ww-theme-paper" },
  Midnight: { className: "ww-theme-midnight" },
  Square: {
    style: { "--ww-radius": "0px", "--ww-surface": "light-dark(#fff, #18181b)" } as CSSProperties,
  },
};

/** A theme class or theme variables set on a wrapper restyle everything inside it. */
export default function ThemeDemo() {
  const [theme, setTheme] = useState("Fjord");

  return (
    <>
      <DemoControls>
        {Object.keys(THEMES).map((name) => (
          <label key={name}>
            <input type="radio" name="theme" checked={name === theme} onChange={() => setTheme(name)} /> {name}
          </label>
        ))}
      </DemoControls>
      <div className={THEMES[theme]?.className} style={THEMES[theme]?.style}>
        <DateLocalizationProvider adapter={adapter}>
          <DemoCalendar scrollable style={{ height: 480 }} />
        </DateLocalizationProvider>
      </div>
    </>
  );
}
