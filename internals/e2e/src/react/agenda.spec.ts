import { testAgenda } from "../shared/agenda";

testAgenda({
  open: async (page, { period = "month", emptyDays = false } = {}) => {
    await page.goto("/?mode=preview&story=calendar--agenda");
    await page.getByLabel("Period").selectOption(period);
    await page.getByLabel("Empty days").setChecked(emptyDays);
  },
});
