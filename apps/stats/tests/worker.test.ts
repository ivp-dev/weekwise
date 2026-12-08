import { clearAccessKeys, issuerOf, verifyAccessToken } from "../src/access";
import { buckets, periodOf } from "../src/usage";
import worker, { type Env } from "../src/worker";

const TEAM = "weekwise.cloudflareaccess.com";
const ISSUER = `https://${TEAM}`;
const AUD = "aud-tag";
const KID = "key-1";

const keys = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"]
);
const publicJwk = { ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: KID };

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const encode = (value: object) => base64Url(new TextEncoder().encode(JSON.stringify(value)));

async function token(
  claims: Record<string, unknown> = {},
  header: Record<string, unknown> = {},
  key = keys.privateKey
) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: "RS256", kid: KID, ...header })}.${encode({ aud: [AUD], iss: ISSUER, exp: now + 600, email: "owner@example.com", ...claims })}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

const sqlCalls: string[] = [];

/** Access's keys and Analytics Engine, as far as the Worker calls them. */
function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  if (url === `${ISSUER}/cdn-cgi/access/certs`) return Promise.resolve(Response.json({ keys: [publicJwk] }));
  if (url.endsWith("/analytics_engine/sql")) {
    const sql = typeof init?.body === "string" ? init.body : "";
    sqlCalls.push(sql);
    if (sql.includes("toStartOfInterval")) return Promise.resolve(Response.json({ data: [] }));
    if (sql.includes("blob5"))
      return Promise.resolve(Response.json({ data: [{ client: "claude-ai", apps: "yes", count: "2" }] }));
    if (sql.includes("blob4")) return Promise.resolve(Response.json({ data: [{ name: "200", count: "5" }] }));
    return Promise.resolve(Response.json({ data: [{ name: "tools/call", count: "3" }] }));
  }
  return Promise.resolve(new Response("unexpected", { status: 500 }));
}

const env = (extra: Partial<Env> = {}): Env => ({
  ASSETS: { fetch: async () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } }) },
  CF_ACCOUNT_ID: "account",
  CF_API_TOKEN: "secret-token",
  ACCESS_TEAM_DOMAIN: TEAM,
  ACCESS_AUD: AUD,
  ...extra,
});

const request = (path: string, jwt?: string, host = "stats.weekwise.dev") =>
  new Request(`https://${host}${path}`, { headers: jwt ? { "cf-access-jwt-assertion": jwt } : {} });

beforeEach(() => {
  clearAccessKeys();
  sqlCalls.length = 0;
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Access token", () => {
  const settings = { teamDomain: TEAM, audience: AUD };

  it("accepts a token signed by the team, for this application", async () => {
    expect(await verifyAccessToken(await token(), settings)).toEqual({ email: "owner@example.com" });
    expect(issuerOf("https://weekwise.cloudflareaccess.com/")).toBe(ISSUER);
  });

  it("rejects another audience, issuer, an expired token and an unsigned one", async () => {
    await expect(verifyAccessToken(await token({ aud: ["other"] }), settings)).rejects.toThrow("audience");
    await expect(
      verifyAccessToken(await token({ iss: "https://evil.cloudflareaccess.com" }), settings)
    ).rejects.toThrow("issuer");
    await expect(verifyAccessToken(await token({ exp: 1 }), settings)).rejects.toThrow("Expired");
    const [header, payload] = (await token()).split(".");
    await expect(verifyAccessToken(`${header}.${payload}.`, settings)).rejects.toThrow("signature");
    await expect(verifyAccessToken(`${encode({ alg: "none", kid: KID })}.${payload}.`, settings)).rejects.toThrow(
      "algorithm"
    );
  });

  it("rejects a token signed by another key under the team's key id", async () => {
    const other = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign"]
    );
    await expect(verifyAccessToken(await token({}, {}, other.privateKey), settings)).rejects.toThrow("signature");
  });

  it("looks for an unknown key id at most once a minute", async () => {
    const certs = () =>
      vi.mocked(fetch).mock.calls.filter(([input]) => input === `${ISSUER}/cdn-cgi/access/certs`).length;
    await verifyAccessToken(await token(), settings);
    expect(certs()).toBe(1);
    for (let i = 0; i < 3; i++)
      await expect(verifyAccessToken(await token({}, { kid: `made-up-${i}` }), settings)).rejects.toThrow("key");
    expect(certs()).toBe(1);

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
    try {
      await expect(verifyAccessToken(await token({}, { kid: "made-up" }), settings)).rejects.toThrow("key");
      expect(certs()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("stats.weekwise.dev worker", () => {
  it("answers 403 without a valid Access token, and with no Access settings", async () => {
    expect((await worker.fetch(request("/"), env())).status).toBe(403);
    expect((await worker.fetch(request("/api/usage"), env())).status).toBe(403);
    expect((await worker.fetch(request("/api/usage", await token({ aud: ["other"] })), env())).status).toBe(403);
    const unconfigured = env({ ACCESS_TEAM_DOMAIN: undefined });
    expect((await worker.fetch(request("/api/usage", await token()), unconfigured)).status).toBe(403);
    expect(sqlCalls).toEqual([]);
  });

  it("serves the page and the usage to a signed-in visitor, with strict headers", async () => {
    const jwt = await token();
    const page = await worker.fetch(request("/", jwt), env());
    expect(page.status).toBe(200);
    expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");

    const response = await worker.fetch(request("/api/usage?days=30", jwt), env());
    expect(response.status).toBe(200);
    const usage = (await response.json()) as {
      days: number;
      timeline: unknown[];
      statuses: unknown[];
      apps: unknown[];
    };
    expect(usage.days).toBe(30);
    expect(usage.timeline).toHaveLength(30);
    expect(usage.statuses).toEqual([{ name: "200", count: 5 }]);
    expect(usage.apps).toEqual([{ name: "claude-ai · yes", count: 2 }]);
    expect(sqlCalls.every((sql) => sql.includes("INTERVAL '30' DAY"))).toBe(true);
    expect(JSON.stringify(usage)).not.toContain("secret-token");
  });

  it("keeps the period out of SQL unless it is one the page offers", async () => {
    const jwt = await token();
    await worker.fetch(request("/api/usage?days=1;DROP", jwt), env());
    expect(sqlCalls.every((sql) => sql.includes("INTERVAL '7' DAY") && !sql.includes("DROP"))).toBe(true);
    expect(periodOf("90")).toBe(90);
    expect(periodOf("365")).toBe(7);
  });

  it("opens on localhost without Access settings, for wrangler dev", async () => {
    const local = env({ ACCESS_TEAM_DOMAIN: undefined, ACCESS_AUD: undefined });
    expect((await worker.fetch(request("/", undefined, "localhost:8787"), local)).status).toBe(200);
  });
});

describe("timeline buckets", () => {
  it("has every hour of a day and every day of a longer period, the last holding now", () => {
    const now = new Date("2026-12-07T08:30:00Z");
    const hours = buckets(1, now);
    expect(hours).toHaveLength(24);
    expect(hours.at(-1)).toBe("2026-12-07 08:00:00");
    expect(hours[0]).toBe("2026-12-06 09:00:00");
    expect(buckets(7, now)).toEqual([
      "2026-12-01 00:00:00",
      "2026-12-02 00:00:00",
      "2026-12-03 00:00:00",
      "2026-12-04 00:00:00",
      "2026-12-05 00:00:00",
      "2026-12-06 00:00:00",
      "2026-12-07 00:00:00",
    ]);
  });
});
