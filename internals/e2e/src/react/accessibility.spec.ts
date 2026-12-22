import { testAccessibility } from "../shared/accessibility";

testAccessibility({
  open: async (page, scene, theme) => {
    await page.goto(`/?mode=preview&story=calendar--${scene === "events" ? "agenda" : "resources"}`);
    await page.getByRole("button", { name: "Today", exact: true }).waitFor();
    await page.evaluate((name) => name && document.body.classList.add(name), theme);
  },
  // the stories' cards have a delete button inside the event, itself a button; Delete does the same
  disabledRules: ["nested-interactive"],
});
