import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLlmsTxt from "starlight-llms-txt";

const repo = "https://github.com/ivp-dev/weekwise";

/** What an agent writing code against weekwise most often gets wrong: it goes first in llms.txt. */
const llmsDetails = `
Important notes for code generation:

- Install one UI package (\`@weekwise/react\` or \`@weekwise/dom\`) and one date adapter
  (\`@weekwise/adapter-date-fns\`, \`-dayjs\`, \`-luxon\` or \`-temporal\`) together with its date library.
  The UI packages never import a date library themselves.
- The calendar does not own events: it renders the items it is given and reports what the user did
  (move, resize, create). Apply the change to your own state and pass the new items back.
- Events are read through resolvers: a key and a start–end pair per item. Items can have any shape.
- Time zones need the Luxon or Temporal adapter; date-fns and Day.js work in the runtime's local zone.
- The adapter's locale sets formats, weekday names, the first day of the week and the interface language.
- Styles live in the \`weekwise\` cascade layer and are themed with CSS variables, so plain CSS overrides them.
`;

export default defineConfig({
  site: "https://weekwise.dev",
  // light-dark() stays native: the calendar and the demos follow the site's color-scheme
  vite: { build: { cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"] } },
  integrations: [
    starlight({
      title: "weekwise",
      description: "Day, week, month, year and agenda calendar with drag-and-drop events, for React or plain DOM.",
      logo: { src: "./src/assets/logo.svg" },
      favicon: "/favicon.svg",
      // Starlight's reset is layered too: the calendar's layer goes after it, or the reset wins
      head: [
        { tag: "style", content: "@layer starlight, weekwise;" },
        // for search engines and services that take no SVG; /favicon.ico is there for those that ask only for it
        { tag: "link", attrs: { rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-96x96.png" } },
        { tag: "link", attrs: { rel: "apple-touch-icon", href: "/apple-touch-icon.png" } },
      ],
      social: [{ icon: "github", label: "GitHub", href: repo }],
      editLink: { baseUrl: `${repo}/edit/main/apps/docs/` },
      customCss: ["@fontsource-variable/inter", "@fontsource-variable/jetbrains-mono", "./src/styles/custom.css"],
      components: { Hero: "./src/components/Hero.astro" },
      plugins: [
        starlightLlmsTxt({
          details: llmsDetails,
          promote: ["index*", "getting-started/introduction", "getting-started/**"],
          demote: ["examples/**"],
          exclude: ["examples/**"],
          optionalLinks: [{ label: "Source code", url: repo, description: "GitHub repository" }],
        }),
      ],
      expressiveCode: {
        themes: ["github-dark-default"],
        styleOverrides: {
          borderRadius: "12px",
          codeBackground: "#18181b",
          codeFontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
          frames: { editorBackground: "#18181b", terminalBackground: "#18181b" },
        },
      },
      sidebar: [
        { label: "Getting started", items: [{ autogenerate: { directory: "getting-started" } }] },
        { label: "Guides", items: [{ autogenerate: { directory: "guides" } }] },
        { label: "Examples", items: [{ autogenerate: { directory: "examples" } }] },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
      ],
    }),
    react(),
  ],
});
