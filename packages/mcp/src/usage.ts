/**
 * Usage of the hosted server, for Workers Analytics Engine (`MCP_USAGE` in wrangler.jsonc): which
 * methods and tools are called, by which client program, with what status. Nothing about the
 * person: no IP, no arguments, no events.
 */

/** The Analytics Engine binding, as far as the worker uses it. */
export interface UsageDataset {
  writeDataPoint(point: { blobs?: string[]; indexes?: string[] }): void;
}

/** One JSON-RPC message of a request, as counted. */
export interface UsageCall {
  /** "initialize", "tools/list", "tools/call", "notifications/initialized"… */
  method: string;
  /** The tool of a tools/call. */
  tool?: string;
  /** The client program, e.g. "claude-ai": from initialize, or from the 2026-07-28 request envelope. */
  client?: string;
}

const CLIENT_INFO_META_KEY = "io.modelcontextprotocol/clientInfo";

/** Names are the client's own words: kept short, and only the characters a program name uses. */
function name(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/[^\w .@/-]/g, "").slice(0, 64);
  return clean || undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** The messages of a JSON-RPC body (one, or a batch); none for anything else. */
export function describeCalls(body: unknown): UsageCall[] {
  const messages = Array.isArray(body) ? body : [body];
  const calls: UsageCall[] = [];
  for (const message of messages) {
    const method = name(record(message)?.method);
    if (!method) continue;
    const params = record(record(message)?.params);
    // oxlint-disable-next-line no-underscore-dangle -- `_meta` is the MCP envelope's name
    const clientInfo = record(params?.clientInfo) ?? record(record(params?._meta)?.[CLIENT_INFO_META_KEY]);
    calls.push({
      method,
      tool: method === "tools/call" ? name(params?.name) : undefined,
      client: name(clientInfo?.name),
    });
  }
  return calls;
}

/** The calls of a POST request, read from a copy of its body; none when it is not JSON. */
export async function readCalls(request: Request): Promise<UsageCall[]> {
  if (request.method !== "POST") return [];
  try {
    return describeCalls(await request.clone().json());
  } catch {
    return [];
  }
}

/**
 * One data point per call: blobs method, tool, client, status; index method. No duration: in a
 * Worker the clock stands still while code only computes, so it would always read 0.
 */
export function writeUsage(dataset: UsageDataset, calls: UsageCall[], status: number): void {
  for (const call of calls) {
    dataset.writeDataPoint({
      blobs: [call.method, call.tool ?? "", call.client ?? "", String(status)],
      indexes: [call.method],
    });
  }
}
