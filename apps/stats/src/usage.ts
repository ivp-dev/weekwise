/**
 * The usage of mcp.weekwise.dev, read from Workers Analytics Engine with its SQL API. The
 * dataset is written by packages/mcp/src/usage.ts: blob1 method, blob2 tool (tools/call),
 * blob3 client program, blob4 HTTP status, blob5 MCP Apps declared ("yes", "other", "no", or ""
 * when the message carries no capabilities); one row per JSON-RPC message.
 * https://developers.cloudflare.com/analytics/analytics-engine/sql-api/
 */

export const DATASET = "weekwise_mcp_usage";
export const PERIODS = [1, 7, 30, 90] as const;

export interface Count {
  name: string;
  count: number;
}

export interface Usage {
  days: number;
  /** "hour" for one day, "day" otherwise; each bucket is there, with 0 when nothing was called. */
  bucket: "hour" | "day";
  timeline: { start: string; count: number }[];
  methods: Count[];
  tools: Count[];
  /** Connections (initialize, server/discover) by the client program that named itself. */
  clients: Count[];
  /** Connections by client program and whether it declared MCP Apps: "claude-ai · yes". */
  apps: Count[];
  statuses: Count[];
}

export interface Credentials {
  accountId: string;
  apiToken: string;
}

/** A period the page offers, 7 days for anything else: nothing from the URL reaches SQL. */
export function periodOf(value: string | null): number {
  const days = Number(value);
  return PERIODS.find((period) => period === days) ?? 7;
}

/** Rows are counted with _sample_interval: Analytics Engine samples under load. */
function queries(days: number) {
  const since = `timestamp > NOW() - INTERVAL '${days}' DAY`;
  const unit = days === 1 ? "HOUR" : "DAY";
  const grouped = (column: string, where = "") =>
    `SELECT ${column} AS name, SUM(_sample_interval) AS count FROM ${DATASET}
     WHERE ${since}${where} GROUP BY name ORDER BY count DESC LIMIT 50 FORMAT JSON`;
  return {
    timeline: `SELECT toStartOfInterval(timestamp, INTERVAL '1' ${unit}) AS start, SUM(_sample_interval) AS count
      FROM ${DATASET} WHERE ${since} GROUP BY start ORDER BY start FORMAT JSON`,
    methods: grouped("blob1"),
    tools: grouped("blob2", " AND blob1 = 'tools/call' AND blob2 != ''"),
    clients: grouped("blob3", " AND blob1 IN ('initialize', 'server/discover') AND blob3 != ''"),
    apps: `SELECT blob3 AS client, blob5 AS apps, SUM(_sample_interval) AS count FROM ${DATASET}
      WHERE ${since} AND blob1 IN ('initialize', 'server/discover') AND blob5 != ''
      GROUP BY client, apps ORDER BY count DESC LIMIT 50 FORMAT JSON`,
    statuses: grouped("blob4"),
  };
}

async function query(sql: string, credentials: Credentials): Promise<Record<string, string>[]> {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/analytics_engine/sql`,
    { method: "POST", headers: { authorization: `Bearer ${credentials.apiToken}` }, body: sql }
  );
  if (!response.ok) throw new Error(`Analytics Engine: HTTP ${response.status}`);
  const { data } = (await response.json()) as { data?: Record<string, string>[] };
  return data ?? [];
}

const counts = (rows: Record<string, string>[]): Count[] =>
  rows.map((row) => ({ name: row.name ?? "", count: Number(row.count) }));

/** "2026-12-07 08:00:00" in UTC, as Analytics Engine writes a DateTime. */
function sqlTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Every bucket of the period, oldest first, the last one holding `now`. */
export function buckets(days: number, now: Date): string[] {
  const hourly = days === 1;
  const step = hourly ? 3600_000 : 86_400_000;
  const last = new Date(now);
  if (hourly) last.setUTCMinutes(0, 0, 0);
  else last.setUTCHours(0, 0, 0, 0);
  const count = hourly ? 24 : days;
  return Array.from({ length: count }, (_, i) => sqlTime(new Date(last.getTime() - (count - 1 - i) * step)));
}

export async function readUsage(days: number, credentials: Credentials, now = new Date()): Promise<Usage> {
  const sql = queries(days);
  const [timeline, methods, tools, clients, apps, statuses] = await Promise.all(
    [sql.timeline, sql.methods, sql.tools, sql.clients, sql.apps, sql.statuses].map((text) => query(text, credentials))
  );
  const byStart = new Map((timeline ?? []).map((row) => [row.start, Number(row.count)]));
  return {
    days,
    bucket: days === 1 ? "hour" : "day",
    timeline: buckets(days, now).map((start) => ({ start, count: byStart.get(start) ?? 0 })),
    methods: counts(methods ?? []),
    tools: counts(tools ?? []),
    clients: counts(clients ?? []),
    apps: (apps ?? []).map((row) => ({
      name: `${row.client || "unnamed"} · ${row.apps ?? ""}`,
      count: Number(row.count),
    })),
    statuses: counts(statuses ?? []),
  };
}
