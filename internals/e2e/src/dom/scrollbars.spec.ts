import { testScrollbars } from "../shared/scrollbars";

testScrollbars({
  open: async (page) => {
    await page.goto("/?resources&view=day");
  },
});
