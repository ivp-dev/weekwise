/**
 * Usage of the hosted server, for Workers Analytics Engine (`MCP_USAGE` in wrangler.jsonc): which
 * methods and tools are called, by which client program, with what status. Nothing about the
 * person: no IP, no arguments, no events.
 */

import { getUiCapability, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { readRequestBody } from "@modelcontextprotocol/server";

import { MAX_REQUEST_BODY_SIZE } from "./http";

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
  /**
   * Whether the client declares MCP Apps, where its capabilities come with the message
   * (initialize, or the 2026-07-28 envelope): "yes" with the HTML view type, "other" for the
   * extension without it, "no" without the extension.
   */
  apps?: "yes" | "other" | "no";
}

const CLIENT_INFO_META_KEY = "io.modelcontextprotocol/clientInfo";
const CLIENT_CAPABILITIES_META_KEY = "io.modelcontextprotocol/clientCapabilities";

function appsSupport(capabilities: Record<string, unknown> | undefined): UsageCall["apps"] {
  if (!capabilities) return undefined;
  const ui = getUiCapability(capabilities);
  if (!ui) return "no";
  return ui.mimeTypes?.includes(RESOURCE_MIME_TYPE) ? "yes" : "other";
}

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
    const envelope = record(params?._meta);
    const clientInfo = record(params?.clientInfo) ?? record(envelope?.[CLIENT_INFO_META_KEY]);
    const capabilities = record(params?.capabilities) ?? record(envelope?.[CLIENT_CAPABILITIES_META_KEY]);
    calls.push({
      method,
      tool: method === "tools/call" ? name(params?.name) : undefined,
      client: name(clientInfo?.name),
      apps: appsSupport(capabilities),
    });
  }
  return calls;
}

/**
 * The calls of a POST request, read from a copy of its body; none when it is not JSON or is
 * larger than the handler reads: the read stops at the limit, so a huge body costs nothing.
 */
export async function readCalls(request: Request): Promise<UsageCall[]> {
  if (request.method !== "POST") return [];
  try {
    const body = await readRequestBody(request.clone(), MAX_REQUEST_BODY_SIZE);
    if (body.tooLarge) return [];
    return describeCalls(JSON.parse(body.text));
  } catch {
    return [];
  }
}

/**
 * One data point per call: blobs method, tool, client, status, MCP Apps; index method. No duration: in a
 * Worker the clock stands still while code only computes, so it would always read 0.
 */
export function writeUsage(dataset: UsageDataset, calls: UsageCall[], status: number): void {
  for (const call of calls) {
    dataset.writeDataPoint({
      blobs: [call.method, call.tool ?? "", call.client ?? "", String(status), call.apps ?? ""],
      indexes: [call.method],
    });
  }
}
