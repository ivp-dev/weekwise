/**
 * mcp.weekwise.dev: the weekwise tools over Streamable HTTP on a Cloudflare Worker, for clients
 * that connect to MCP servers by URL (claude.ai, ChatGPT). `/mcp` is the endpoint; the root
 * points to the guide. The tools only compute: nothing is stored and no key is needed.
 */
import { createWeekwiseMcpHandler } from "./http";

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

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
      return withCors(await handler.fetch(request));
    }
    if (pathname === "/" && request.method === "GET") return Response.redirect(GUIDE_URL, 302);
    return new Response("Not found. The MCP endpoint is /mcp.", { status: 404 });
  },
};
