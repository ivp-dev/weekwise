import { useMemo, useState } from "react";

import { DateLocalizationProvider } from "@weekwise/react";
import { LuxonAdapter } from "@weekwise/adapter-luxon";

import { DemoCalendar } from "./DemoCalendar";
import { DemoControls } from "./DemoControls";

const ZONES = ["Europe/London", "America/New_York", "Asia/Tokyo", "Australia/Sydney"];

/** The same events shown in another time zone: days start at that zone's midnight. */
export default function TimeZoneDemo() {
  const [timeZone, setTimeZone] = useState(ZONES[1] ?? "UTC");
  const adapter = useMemo(() => new LuxonAdapter({ locale: "en-GB", timeZone }), [timeZone]);

  return (
    <>
      <DemoControls>
        <label>
          Time zone{" "}
          <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
            {ZONES.map((zone) => (
              <option key={zone}>{zone}</option>
            ))}
          </select>
        </label>
      </DemoControls>
      <DateLocalizationProvider adapter={adapter}>
        <DemoCalendar scrollable style={{ height: 520 }} />
      </DateLocalizationProvider>
    </>
  );
}
