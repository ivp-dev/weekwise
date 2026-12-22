import { Client } from "@modelcontextprotocol/client";
import { EXTENSION_ID, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { InMemoryTransport } from "@modelcontextprotocol/server";

import { createWeekwiseMcpServer } from "../src";
import { CALENDAR_VIEW_URI, fingerprint } from "../src/calendar/tool";

async function connect() {
  const server = createWeekwiseMcpServer({ timeZone: "Europe/Berlin" });
  const client = new Client(
    { name: "test", version: "1.0.0" },
    { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } }
  );
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

describe("show_calendar", () => {
  it("names the view by a fingerprint of it, so a changed view is a new URI", () => {
    expect(CALENDAR_VIEW_URI).toMatch(/^ui:\/\/weekwise\/calendar\.html\?v=[0-9a-f]{8}$/);
    expect(fingerprint("a")).toBe("e40c292c");
    expect(fingerprint("<html>")).not.toBe(fingerprint("<html> "));
  });

  it("serves the current view under the URIs of earlier deploys, listing only the current one", async () => {
    const client = await connect();
    for (const uri of ["ui://weekwise/calendar.html?v=0123abcd"]) {
      const { contents } = await client.readResource({ uri });
      expect(contents[0]).toMatchObject({ uri, mimeType: "text/html;profile=mcp-app" });
      expect(contents[0] && "text" in contents[0] ? contents[0].text : "").toMatch(/^<!doctype html>/);
    }
    for (const uri of [
      "ui://weekwise/calendar.html",
      "ui://weekwise/calendar-bdef2de7.html",
      "ui://weekwise/calendar.html?v=x",
      "ui://weekwise/other.html",
    ])
      await expect(client.readResource({ uri })).rejects.toThrow("not found");
    const { resources } = await client.listResources();
    expect(resources.map((resource) => resource.uri)).toEqual([CALENDAR_VIEW_URI]);
  });

  it("links the tool to the calendar view", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const tool = tools.find((candidate) => candidate.name === "show_calendar");
    expect(tool?._meta).toMatchObject({ ui: { resourceUri: CALENDAR_VIEW_URI } });
  });

  it("serves the view as one HTML document with the calendar inside", async () => {
    const client = await connect();
    const { contents } = await client.readResource({ uri: CALENDAR_VIEW_URI });
    const [view] = contents;
    expect(view).toMatchObject({ uri: CALENDAR_VIEW_URI, mimeType: "text/html;profile=mcp-app" });
    const html = view && "text" in view ? view.text : "";
    expect(html).toMatch(/^<!doctype html>/);
    // the calendar's stylesheet and the bundled script, with no external resources
    expect(html).toContain(".ww-event");
    expect(html).toContain("<script>");
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/);
  });

  it("hands the view the events and proposals in the zone's ISO times", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "show_calendar",
      arguments: {
        title: "Design review",
        events: [
          { title: "Standup", start: "2026-12-08T09:00", end: "2026-12-08T09:15" },
          // as calendars export them: the end is the day after the last
          { title: "Holiday", start: "2026-12-09", end: "2026-12-10", allDay: true },
        ],
        proposals: [{ start: "2026-12-08T13:00:00Z", end: "2026-12-08T14:00:00Z" }],
        workingDays: [5, 1, 2, 3, 4, 1],
      },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({
      title: "Design review",
      timeZone: "Europe/Berlin",
      locale: "en-GB",
      pick: "time",
      view: "week",
      timeStep: 15,
      date: "2026-12-08",
      hours: { from: 7, to: 21 },
      workingDays: [1, 2, 3, 4, 5],
      events: [
        {
          id: "event-1",
          title: "Standup",
          start: "2026-12-08T09:00:00+01:00",
          end: "2026-12-08T09:15:00+01:00",
          allDay: false,
        },
        {
          id: "event-2",
          title: "Holiday",
          start: "2026-12-09T00:00:00+01:00",
          end: "2026-12-10T00:00:00+01:00",
          allDay: true,
        },
      ],
      proposals: [
        {
          id: "proposal-1",
          start: "2026-12-08T14:00:00+01:00",
          end: "2026-12-08T15:00:00+01:00",
          label: "08/12/2026, 14:00 - 15:00",
        },
      ],
    });
  });

  it("hands the view a recurring event's rule, with its cancelled starts in the zone's ISO times", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "show_calendar",
      arguments: {
        events: [
          {
            title: "Standup",
            start: "2026-12-07T09:00",
            end: "2026-12-07T09:15",
            rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
            exclude: ["2026-12-09T08:00:00Z"],
          },
          { title: "Payday", start: "2026-12-01", end: "2026-12-02", allDay: true, rrule: "FREQ=MONTHLY" },
        ],
      },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      events: [
        {
          id: "event-1",
          start: "2026-12-07T09:00:00+01:00",
          rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
          exclude: ["2026-12-09T09:00:00+01:00"],
        },
        { id: "event-2", allDay: true, rrule: "FREQ=MONTHLY", exclude: [] },
      ],
    });

    const wrong = await client.callTool({
      name: "show_calendar",
      arguments: { events: [{ start: "2026-12-07T09:00", end: "2026-12-07T09:15", rrule: "FREQ=HOURLY" }] },
    });
    expect(wrong.isError).toBe(true);
    expect(JSON.stringify(wrong.content)).toContain("events[0].rrule:");
  });

  it("hands the view proposed days when days are picked", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "show_calendar",
      arguments: {
        title: "Team offsite",
        proposals: [
          { start: "2026-12-08", end: "2026-12-10", allDay: true },
          { start: "2026-12-11", end: "2026-12-12", allDay: true },
        ],
        view: "month",
      },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      pick: "days",
      view: "month",
      date: "2026-12-08",
      proposals: [
        {
          id: "proposal-1",
          start: "2026-12-08T00:00:00+01:00",
          end: "2026-12-10T00:00:00+01:00",
          label: "8 December 2026 – 9 December 2026",
        },
        {
          id: "proposal-2",
          start: "2026-12-11T00:00:00+01:00",
          end: "2026-12-12T00:00:00+01:00",
          label: "11 December 2026",
        },
      ],
    });
  });

  it("tells the model how to propose days", async () => {
    const client = await connect();
    const call = async (args: Record<string, unknown>) => {
      const result = await client.callTool({ name: "show_calendar", arguments: args });
      expect(result.isError).toBe(true);
      return result.content;
    };
    expect(
      await call({
        proposals: [
          { start: "2026-12-08", end: "2026-12-09", allDay: true },
          { start: "2026-12-08T14:00", end: "2026-12-08T15:00" },
        ],
      })
    ).toEqual([{ type: "text", text: "proposals: either every proposal is days (`allDay: true`) or none is." }]);
    expect(await call({ view: "month" })).toEqual([
      { type: "text", text: 'view "month" shows only with `pick: "days"`: times are picked in "day" or "week".' },
    ]);
    expect(await call({ pick: "time", proposals: [{ start: "2026-12-08", end: "2026-12-09", allDay: true }] })).toEqual(
      [{ type: "text", text: 'proposals are days (`allDay: true`): pass `pick: "days"`, or propose times.' }]
    );
  });

  describe("with several people, some days or nothing to pick", () => {
    const call = async (args: Record<string, unknown>) => {
      const client = await connect();
      return client.callTool({ name: "show_calendar", arguments: args });
    };
    const at = (from: string, to: string) => ({ start: `2026-12-08T${from}`, end: `2026-12-08T${to}` });

    it("opens the day with a column for each person the events name", async () => {
      const events = [
        { title: "Planning", ...at("10:00", "12:00"), who: ["Anna", "Ben"] },
        { title: "Standup", ...at("09:00", "09:15") },
        { title: "Call", ...at("14:00", "15:00"), who: ["Clara"] },
      ];
      const { structuredContent } = await call({ events });
      expect(structuredContent).toMatchObject({
        view: "day",
        people: ["Anna", "Ben", "Clara"],
        events: [{ who: ["Anna", "Ben"] }, {}, { who: ["Clara"] }],
      });

      // the people asked for, in their order, and the events of no one else
      const some = await call({ events, people: ["Ben", "Dora"], view: "week" });
      expect(some.structuredContent).toMatchObject({ view: "week", people: ["Ben", "Dora"] });
      expect((some.structuredContent as { events: unknown[] }).events).toEqual([
        expect.objectContaining({ title: "Planning", who: ["Ben"] }),
        expect.not.objectContaining({ who: expect.anything() }),
      ]);
    });

    it("opens the week where days are picked, or where the day has no room for everyone", async () => {
      const offsite = await call({
        events: [{ title: "Planning", ...at("10:00", "12:00"), who: ["Anna", "Ben"] }],
        proposals: [{ start: "2026-12-08", end: "2026-12-10", allDay: true }],
      });
      expect(offsite.structuredContent).toMatchObject({ pick: "days", view: "week", people: ["Anna", "Ben"] });

      const events = Array.from({ length: 13 }, (_, idx) => ({ ...at("10:00", "11:00"), who: [`Person ${idx}`] }));
      const team = await call({ events, pick: "none", view: "agenda" });
      expect((team.structuredContent as { events: unknown[] }).events).toHaveLength(13);
      expect((await call({ events })).structuredContent).toMatchObject({ view: "week" });
    });

    it("shows some days in a row, without the days off", async () => {
      const { structuredContent } = await call({ date: "2026-12-10", days: 3, hideDaysOff: true });
      expect(structuredContent).toMatchObject({
        view: "week",
        days: 3,
        workingDays: [1, 2, 3, 4, 5],
        hiddenDays: [0, 6],
      });
    });

    it("only shows the events, and tells that no message follows", async () => {
      const result = await call({ pick: "none", view: "agenda", date: "2026-12-08" });
      expect(result.structuredContent).toMatchObject({ pick: "none", view: "agenda" });
      expect(JSON.stringify(result.content)).toContain("no message follows");
    });

    it("tells the model what does not go together", async () => {
      const errors: [Record<string, unknown>, RegExp][] = [
        [{ pick: "none", proposals: [at("10:00", "11:00")] }, /leave out `proposals`/],
        [{ view: "agenda" }, /"agenda" shows only with `pick/],
        [{ view: "day", days: 3 }, /days are shown in the view/],
        [
          { hideDaysOff: true, proposals: [{ start: "2026-12-12T10:00", end: "2026-12-12T11:00" }] },
          /proposals\[0\] starts on a day `hideDaysOff` hides/,
        ],
        [
          {
            view: "day",
            events: Array.from({ length: 13 }, (_, idx) => ({ ...at("10:00", "11:00"), who: [`Person ${idx}`] })),
          },
          /13 people/,
        ],
      ];
      for (const [args, message] of errors) {
        const result = await call(args);
        expect(result.isError).toBe(true);
        expect((result.content as { text: string }[])[0]?.text).toMatch(message);
      }
    });
  });

  it("tells the model what is wrong with the input", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "show_calendar",
      arguments: { proposals: [{ start: "2026-12-08T15:00", end: "2026-12-08T14:00" }] },
    });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([{ type: "text", text: "proposals[0]: end must be later than start." }]);
  });
});
