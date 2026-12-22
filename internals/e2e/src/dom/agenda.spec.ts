import { testAgenda } from "../shared/agenda";

testAgenda({
  open: async (page, { period = "month", emptyDays = false } = {}) => {
    await page.goto(`/?agenda=${period}${emptyDays ? "&emptyDays" : ""}`);
  },
});
