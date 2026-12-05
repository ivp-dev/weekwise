/** @type {import('@ladle/react').UserConfig} */
export default {
  stories: "src/**/*.stories.{ts,tsx}",
  outDir: "build/ladle",
  addons: {
    control: {
      enabled: true,
    },
    action: {
      enabled: true,
    },
  },
};
