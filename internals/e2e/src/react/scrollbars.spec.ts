import { testScrollbars } from "../shared/scrollbars";

testScrollbars({
  open: async (page) => {
    await page.goto("/?mode=preview&story=calendar--resources");
  },
});
