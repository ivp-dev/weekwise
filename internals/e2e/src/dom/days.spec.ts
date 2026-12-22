import { testDays } from "../shared/days";

testDays({
  open: async (page, { days = 0, hideWeekends }) => {
    await page.goto(`/?days=${days}${hideWeekends ? "&hideWeekends" : ""}`);
  },
});
