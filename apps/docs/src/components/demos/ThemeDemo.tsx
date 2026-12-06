import { useState } from "react";
import type { CSSProperties } from "react";

import { DateLocalizationProvider } from "@weekwise/react";
import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";

const adapter = new DateFnsAdapter();

/** A value for the light theme and one for the dark, chosen by the page's color-scheme. */
const ld = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

const THEMES = {
  Indigo: {},
  Teal: {
    "--ww-accent": ld("#0f766e", "#2dd4bf"),
    "--ww-accent-soft": ld("#e3f5f1", "#12302b"),
    "--ww-today-bg": ld("#f6fbfa", "#13201e"),
    "--ww-now": ld("#0f766e", "#2dd4bf"),
  },
  Ember: {
    "--ww-accent": ld("#c2410c", "#fb923c"),
    "--ww-accent-soft": ld("#fff1e6", "#36200f"),
    "--ww-today-bg": ld("#fffaf5", "#221a14"),
    "--ww-now": ld("#c2410c", "#fb923c"),
  },
  Square: { "--ww-radius": "0px", "--ww-surface": ld("#fff", "#18181b"), "--ww-border": ld("#e4e4e7", "#2a2a2f") },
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
            <input type="radio" name="theme" checked={name === theme} onChange={() => setTheme(name as Theme)} /> {name}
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
