/** @type {import('@ladle/react').UserConfig} */
export default {
  stories: "src/**/*.stories.{ts,tsx}",
  outDir: "build/ladle",
  // Alt with an arrow moves the focused event of the calendar, not to another story
  hotkeys: {
    nextStory: [],
    previousStory: [],
    nextComponent: [],
    previousComponent: [],
  },
  addons: {
    control: {
      enabled: true,
    },
    action: {
      enabled: true,
    },
  },
};
