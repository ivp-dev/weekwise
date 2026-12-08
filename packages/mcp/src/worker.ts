/**
 * mcp.weekwise.dev: the weekwise tools over Streamable HTTP on a Cloudflare Worker, for clients
 * that connect to MCP servers by URL (claude.ai, ChatGPT). The root is the endpoint; a browser
 * opening it goes to the guide. The tools only compute: nothing is stored and no key is needed.
 *
 * Each client IP has a request limit (`MCP_RATE_LIMIT` in wrangler.jsonc). claude.ai and ChatGPT
 * call from their own servers, so many of their users share an IP: the limit is generous, a guard
 * against abuse rather than a quota per user.
 *
 * `MCP_USAGE` counts the calls by method, tool, client program and status (src/usage.ts).
 *
 * `OPENAI_APPS_CHALLENGE`, when set, is served at /.well-known/openai-apps-challenge: the
 * ChatGPT app directory checks with it that the server's domain is ours.
 */
import { JSONRPC_VERSION } from "@modelcontextprotocol/server";

import { createWeekwiseMcpHandler } from "./http";
import { ICON_URL } from "./server";
import { readCalls, writeUsage, type UsageCall, type UsageDataset } from "./usage";

const GUIDE_URL = "https://weekwise.dev/guides/ai-agents/";

const handler = createWeekwiseMcpHandler();

/** Browser-based clients call from another origin; there are no cookies or credentials to protect. */
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers":
    "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
  "access-control-max-age": "86400",
};

/** The rate limiting binding of Workers, as far as the worker uses it. */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  /** Absent outside Cloudflare, e.g. in tests: then nothing is limited. */
  MCP_RATE_LIMIT?: RateLimit;
  /** Absent outside Cloudflare: then nothing is counted. */
  MCP_USAGE?: UsageDataset;
  /** The token OpenAI's app review asks to find at /.well-known/openai-apps-challenge (a secret in the dashboard). */
  OPENAI_APPS_CHALLENGE?: string;
}

/** Seconds of the limiter's period: a client over the limit tries again after it. */
const RATE_LIMIT_PERIOD = 60;

/** How a request refused by the limit is counted: its body is not read, so one point per request. */
const RATE_LIMITED_CALL: UsageCall = { method: "(rate limited)" };

/** A JSON-RPC error with HTTP 429, so that both an MCP client and a person reading it see why. */
function tooManyRequests(): Response {
  const body = {
    jsonrpc: JSONRPC_VERSION,
    id: null,
    error: { code: -32000, message: `Too many requests to mcp.weekwise.dev; try again in ${RATE_LIMIT_PERIOD} s.` },
  };
  return Response.json(body, { status: 429, headers: { ...CORS_HEADERS, "retry-after": String(RATE_LIMIT_PERIOD) } });
}

/** A person opening the address in a browser, not an MCP client: they get the guide. */
function isBrowserPage(request: Request): boolean {
  const accept = request.headers.get("accept") ?? "";
  return request.method === "GET" && accept.includes("text/html") && !accept.includes("text/event-stream");
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request: Request, env: Env = {}): Promise<Response> {
    const { pathname, hostname } = new URL(request.url);
    if (pathname === "/.well-known/openai-apps-challenge" && env.OPENAI_APPS_CHALLENGE)
      return new Response(env.OPENAI_APPS_CHALLENGE.trim(), { headers: { "content-type": "text/plain" } });
    // hosts that draw a server by its site's icon ask for this one
    if (pathname === "/favicon.ico") return Response.redirect(ICON_URL, 301);
    if (pathname !== "/")
      return new Response("Not found. The MCP endpoint is https://mcp.weekwise.dev.", { status: 404 });
    if (isBrowserPage(request)) return Response.redirect(GUIDE_URL, 302);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    // previews (workers.dev) share the dataset: their traffic would skew the production numbers
    const usage = hostname.endsWith(".workers.dev") ? undefined : env.MCP_USAGE;
    // the limit comes before anything reads the body: a client over it costs no parsing
    const ip = request.headers.get("cf-connecting-ip");
    if (ip && env.MCP_RATE_LIMIT && !(await env.MCP_RATE_LIMIT.limit({ key: ip })).success) {
      const response = tooManyRequests();
      if (usage) writeUsage(usage, [RATE_LIMITED_CALL], response.status);
      return response;
    }
    const calls = usage ? await readCalls(request) : [];
    const response = withCors(await handler.fetch(request));
    if (usage) writeUsage(usage, calls, response.status);
    return response;
  },
};
