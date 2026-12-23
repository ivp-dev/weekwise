import { testColumns } from "../shared/columns";

testColumns({
  open: async (page) => {
    await page.goto("/?mode=preview&story=calendar--resources");
  },
  allDayRow: "[data-all-day-row]",
});
