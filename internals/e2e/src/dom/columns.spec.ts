import { testColumns } from "../shared/columns";

testColumns({
  open: async (page) => {
    await page.goto("/?resources&view=day");
  },
  allDayRow: ".ww-allday",
});
