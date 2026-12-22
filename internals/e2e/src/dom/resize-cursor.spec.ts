import { testResizeCursor } from "../shared/resize-cursor";

testResizeCursor({
  open: async (page) => {
    await page.goto("/?agenda");
  },
});
