import { testAccessibility } from "../shared/accessibility";

testAccessibility({
  open: async (page, scene, theme) => {
    const name = scene === "events" ? "agenda" : "resources";
    await page.goto(`/?${name}&theme=${theme.replace("ww-theme-", "")}`);
    await page.getByRole("button", { name: "Today", exact: true }).waitFor();
  },
});
