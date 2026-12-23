import { testMonth } from "../shared/month";

testMonth({
  open: async (page) => {
    await page.goto("/?view=month");
  },
});
