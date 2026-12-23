import { testMonth } from "../shared/month";

testMonth({
  open: async (page) => {
    await page.goto("/?mode=preview&story=calendar--month");
  },
});
