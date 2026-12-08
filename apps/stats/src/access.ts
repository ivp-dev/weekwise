/**
 * Cloudflare Access in front of the Worker: Access signs in the visitor and passes a JWT in
 * `Cf-Access-Jwt-Assertion`. The Worker checks it too, so a request that does not come
 * through Access (a misconfigured application, a stray route) gets nothing.
 * https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */

export interface AccessSettings {
  /** The team domain, e.g. "weekwise.cloudflareaccess.com" or its https:// URL. */
  teamDomain: string;
  /** The Application Audience (AUD) tag of the Access application. */
  audience: string;
}

export interface AccessIdentity {
  email?: string;
}

interface Jwk extends JsonWebKey {
  kid?: string;
}

interface CachedKeys {
  keys: Map<string, CryptoKey>;
  fetchedAt: number;
}

/** Access rotates its keys every six weeks: an hour of cache is plenty and cheap. */
const KEYS_MAX_AGE = 60 * 60 * 1000;
/**
 * A key not in the cache is looked for again at most this often: a token with a made-up
 * `kid` must not make every request fetch the keys.
 */
const KEYS_MIN_REFETCH = 60 * 1000;
const keyCache = new Map<string, CachedKeys>();

/** "https://team.cloudflareaccess.com", whatever form the setting has. */
export function issuerOf(teamDomain: string): string {
  const host = teamDomain
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return `https://${host}`;
}

function base64UrlBytes(part: string): Uint8Array<ArrayBuffer> {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64UrlJson(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(new TextDecoder().decode(base64UrlBytes(part)));
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Malformed token");
  return value as Record<string, unknown>;
}

async function fetchKeys(issuer: string): Promise<Map<string, CryptoKey>> {
  const response = await fetch(`${issuer}/cdn-cgi/access/certs`);
  if (!response.ok) throw new Error(`Access keys: HTTP ${response.status}`);
  const { keys } = (await response.json()) as { keys?: Jwk[] };
  const entries = await Promise.all(
    (keys ?? [])
      .filter((jwk): jwk is Jwk & { kid: string } => Boolean(jwk.kid) && jwk.kty === "RSA")
      .map(async ({ kid, ...material }) => {
        const key = await crypto.subtle.importKey(
          "jwk",
          material,
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["verify"]
        );
        return [kid, key] as const;
      })
  );
  const imported = new Map<string, CryptoKey>(entries);
  keyCache.set(issuer, { keys: imported, fetchedAt: Date.now() });
  return imported;
}

async function keyFor(issuer: string, kid: string): Promise<CryptoKey | undefined> {
  const cached = keyCache.get(issuer);
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  const key = age < KEYS_MAX_AGE ? cached?.keys.get(kid) : undefined;
  if (key) return key;
  // a key not seen yet may be a rotated one: fetch once more, unless the keys are that new
  if (cached && age < KEYS_MIN_REFETCH) return undefined;
  return (await fetchKeys(issuer)).get(kid);
}

/** The identity in a valid Access token; throws for anything else. */
export async function verifyAccessToken(
  token: string,
  settings: AccessSettings,
  now: number = Date.now()
): Promise<AccessIdentity> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];
  const header = base64UrlJson(headerPart);
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("Unexpected token algorithm");

  const issuer = issuerOf(settings.teamDomain);
  const key = await keyFor(issuer, header.kid);
  if (!key) throw new Error("Unknown signing key");
  const signed = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, base64UrlBytes(signaturePart), signed);
  if (!valid) throw new Error("Bad signature");

  const payload = base64UrlJson(payloadPart);
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(settings.audience)) throw new Error("Wrong audience");
  if (payload.iss !== issuer) throw new Error("Wrong issuer");
  const seconds = now / 1000;
  if (typeof payload.exp !== "number" || payload.exp <= seconds) throw new Error("Expired token");
  if (typeof payload.nbf === "number" && payload.nbf > seconds + 60) throw new Error("Token not valid yet");
  return { email: typeof payload.email === "string" ? payload.email : undefined };
}

/** For tests: forget the fetched keys. */
export function clearAccessKeys(): void {
  keyCache.clear();
}
