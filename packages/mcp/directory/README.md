# App directory listings

What the Claude connectors directory and the ChatGPT app directory ask for, ready to paste.
The server is the hosted one, `https://mcp.weekwise.dev` (Streamable HTTP, no auth).

| File               | What                                                                    |
| ------------------ | ----------------------------------------------------------------------- |
| `icon.png`         | Icon, 512×512, transparent background                                   |
| `icon.svg`         | The same icon as SVG                                                    |
| `1-week.png`       | Screenshot: a week with busy time and two proposed times                |
| `2-week-dark.png`  | Screenshot: the same in the dark theme                                  |
| `3-month.png`      | Screenshot: the month view                                              |

The screenshots come from `pnpm screenshot:directory` (scripts/directory-screenshots.ts).

## Common

- **Name:** weekwise
- **Tagline (≤30 chars):** Schedule meetings in chat
- **Description:**
  weekwise gives your assistant exact calendar arithmetic and a calendar to pick a time in. It
  finds the free slots around everyone's busy time, spots overlapping events, and turns phrases
  like "next Friday at 3 pm" into exact dates, correctly across time zones and daylight saving.
  When it is time to choose, it shows an interactive week or month calendar in the chat: you
  pick a proposed time, move or resize it, or draw your own, and confirm. weekwise does not read
  or change your calendar and needs no account; it only works with what the assistant sends it.
- **Category:** Productivity
- **Website:** <https://weekwise.dev>
- **Documentation:** <https://weekwise.dev/guides/ai-agents/>
- **Privacy policy:** <https://weekwise.dev/privacy/>
- **Terms of use:** <https://weekwise.dev/terms/>
- **Support:** <https://github.com/ivp-dev/weekwise/issues>
- **Source:** <https://github.com/ivp-dev/weekwise> (MIT)
- **Authentication:** none

## Tools

All four tools only compute an answer from their arguments: they read and change no data, call
nothing outside the server, and give the same answer to the same call.

| Tool                | Title               | readOnly | destructive | idempotent | openWorld |
| ------------------- | ------------------- | -------- | ----------- | ---------- | --------- |
| `find_free_slots`   | Find free slots     | true     | false       | true       | false     |
| `detect_conflicts`  | Detect conflicts    | true     | false       | true       | false     |
| `resolve_datetime`  | Resolve a date-time | true     | false       | true       | false     |
| `show_calendar`     | Show calendar       | true     | false       | true       | false     |

Justifications (ChatGPT asks for one per hint):

- **readOnlyHint: true.** The tools compute free slots, overlaps, a date or the data of the
  calendar view from the arguments and return it. There is no account, database or calendar
  behind the server to change.
- **destructiveHint: false.** Nothing is created, changed or deleted anywhere; `show_calendar`
  books nothing either, the user's choice comes back as their next message.
- **openWorldHint: false.** The server calls no other service and the calendar view loads
  nothing from the internet (its CSP allows no connections). Results depend only on the call.
- **idempotentHint: true.** The same call gives the same result.

## Screenshots and their prompts

1. `1-week.png`: "Find an hour for a design review with Anna this week. Here are my meetings:
   Tue 9:00–9:30, Tue 10:00–12:00 Planning, Wed 12:00–13:00 Lunch, Thursday is an offsite. Show
   me the options in a calendar."
2. `2-week-dark.png`: the same prompt, in the dark theme.
3. `3-month.png`: the same prompt, then "show me the whole month".

## ChatGPT

- **Display name (≤30):** weekwise
- **Short description (≤30):** Schedule meetings in chat
- **Starter prompts:**
  1. Find a free hour for a meeting with Anna this week
  2. What's the exact date of next Friday at 3 pm in Tokyo?
  3. Do any of my meetings tomorrow overlap?
- **Domain verification:** set the token as the `OPENAI_APPS_CHALLENGE` secret of the
  `weekwise-mcp` Worker; the server answers it at
  `https://mcp.weekwise.dev/.well-known/openai-apps-challenge`.
- **Demo video:** to record (prompt 1 above, from asking to the confirmed time).

### Test cases

Positive (weekwise should be used):

1. "Find a 30-minute slot tomorrow between 9 and 17 Berlin time around these meetings: 10:00–11:00
   and 13:00–14:30." → `find_free_slots` with the busy times, `timeZone: "Europe/Berlin"`;
   answers 9:00–9:30 or another slot outside the meetings.
2. "Show me the free times for a 1-hour call this week in a calendar so I can pick." →
   `find_free_slots`, then `show_calendar` with the slots as proposals; the user confirms a time
   and it arrives as their next message.
3. "What date is two weeks from next Monday?" → `resolve_datetime`; returns the exact ISO date
   and a label to confirm.
4. "Do these overlap: standup 9:00–9:15, interview 9:10–10:00, lunch 12:00–13:00?" →
   `detect_conflicts`; reports standup and interview overlapping 9:10–9:15.
5. "My colleague is in New York and I'm in London. Find an hour on Thursday that is within
   working hours for both of us." → `find_free_slots` in `Europe/London` with working hours
   limited to the overlap of both days (14:00–17:00 London); returns slots in that window.

Negative (weekwise should not be used):

1. "Book a meeting with Anna in my Google Calendar." → weekwise cannot read or write calendars;
   the assistant should use a calendar connector, or say it cannot book.
2. "What's the history of the Gregorian calendar?" → a general question, no tool call.
3. "Translate 'see you next week' into German." → not a calendar computation, no tool call.

### Release notes

First release of weekwise in ChatGPT: find free slots around everyone's busy time, detect
overlapping events, resolve relative dates into exact date-times in any time zone, and pick a
time in an interactive week or month calendar right in the chat.

## Still to do by hand

- Claude: submit at <https://claude.ai/directory/manage> (questions: <mcp-review@anthropic.com>).
- ChatGPT: verify the developer account, verify the domain (see above), record the demo video,
  then submit on the OpenAI developer platform.
