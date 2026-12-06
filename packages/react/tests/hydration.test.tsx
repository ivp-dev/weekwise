import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import { DateFnsAdapter } from "@weekwise/adapter-date-fns";

import Calendar from "../src/Calendar";
import { DateLocalizationProvider } from "../src/date-localization";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * Next.js prerenders pages on the server (often at build time) and hydrates
 * them later in the browser. Today's column renders client-only parts (the now
 * line, a portal) and time-dependent styles: none of them may differ between
 * the server HTML and the hydrating render.
 */
it("hydrates server HTML rendered minutes earlier without mismatches", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const ui = (
    <DateLocalizationProvider adapter={DateFnsAdapter}>
      <Calendar renderEvent={() => null} />
    </DateLocalizationProvider>
  );

  // Server: no DOM, 10:00
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
  vi.stubGlobal("document", undefined);
  const html = renderToString(ui);
  vi.unstubAllGlobals();

  // Browser: 10:05
  vi.setSystemTime(new Date(2026, 11, 3, 10, 5));
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);

  const errors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args) => {
    const message = args.map(String).join(" ");
    // React 18's server renderer warns about useLayoutEffect; unrelated to hydration
    if (!message.includes("useLayoutEffect does nothing on the server")) errors.push(message);
  });

  await act(async () => {
    hydrateRoot(container, ui, { onRecoverableError: (error) => errors.push(String(error)) });
  });

  expect(errors).toEqual([]);
  // after hydration the now line appears with the browser's time
  expect(container.ownerDocument.querySelector<HTMLElement>("[data-now]")?.dataset.now).toBe("10:05");
  container.remove();
});
