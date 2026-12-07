/**
 * stats.weekwise.dev: a page with the usage of mcp.weekwise.dev (public/), and /api/usage that
 * reads it from Analytics Engine with a read-only API token kept in the Worker's secrets.
 *
 * Only for the owner: Cloudflare Access signs the visitor in, and the Worker checks the
 * Access token on every request (src/access.ts). Without the Access settings it answers 403,
 * except on localhost for `pnpm dev`.
 */
import { verifyAccessToken } from "./access";
import { periodOf, readUsage } from "./usage";

/** The static assets binding, as far as the Worker uses it. */
export interface Assets {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: Assets;
  /** Secrets, set in the dashboard or with `wrangler secret put`. */
  CF_ACCOUNT_ID?: string;
  CF_API_TOKEN?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

function secured(response: Response, cache = "private, no-store"): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  headers.set("cache-control", cache);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function text(status: number, message: string): Response {
  return secured(new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } }));
}

function isLocal(request: Request): boolean {
  const { hostname } = new URL(request.url);
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/** Whether the request came through Access; on localhost without Access settings, yes. */
async function signedIn(request: Request, env: Env): Promise<boolean> {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return isLocal(request);
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return false;
  try {
    await verifyAccessToken(token, { teamDomain: env.ACCESS_TEAM_DOMAIN, audience: env.ACCESS_AUD });
    return true;
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!(await signedIn(request, env))) return text(403, "Forbidden");
    const url = new URL(request.url);
    if (url.pathname !== "/api/usage") return secured(await env.ASSETS.fetch(request), "private, max-age=300");
    if (request.method !== "GET") return text(405, "Method not allowed");
    if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) return text(500, "CF_ACCOUNT_ID and CF_API_TOKEN are not set");
    try {
      const usage = await readUsage(periodOf(url.searchParams.get("days")), {
        accountId: env.CF_ACCOUNT_ID,
        apiToken: env.CF_API_TOKEN,
      });
      return secured(Response.json(usage), "private, max-age=60");
    } catch (error) {
      console.error(error);
      return text(502, "Analytics Engine did not answer");
    }
  },
};
