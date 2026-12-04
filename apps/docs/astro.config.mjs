import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const repo = "https://github.com/ivp-dev/weekwise";

export default defineConfig({
  site: "https://weekwise.dev",
  integrations: [
    starlight({
      title: "weekwise",
      description: "Day, week and month calendar with drag-and-drop events, for React or plain DOM.",
      logo: { src: "./src/assets/logo.svg" },
      favicon: "/favicon.svg",
      // Starlight's reset is layered too: the calendar's layer goes after it, or the reset wins
      head: [{ tag: "style", content: "@layer starlight, weekwise;" }],
      social: [{ icon: "github", label: "GitHub", href: repo }],
      editLink: { baseUrl: `${repo}/edit/main/apps/docs/` },
      customCss: ["@fontsource-variable/inter", "@fontsource-variable/jetbrains-mono", "./src/styles/custom.css"],
      components: { Hero: "./src/components/Hero.astro" },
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
