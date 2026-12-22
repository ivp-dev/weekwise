import { testDays } from "../shared/days";

testDays({
  open: async (page, { days = 0, hideWeekends = false }) => {
    await page.goto("/?mode=preview&story=calendar--days");
    await page.getByLabel("Days", { exact: true }).selectOption(String(days));
    await page.getByLabel("Hide weekends").setChecked(hideWeekends);
  },
});
