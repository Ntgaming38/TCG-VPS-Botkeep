import express, { type Express, type RequestHandler } from "express";
import { isIP } from "node:net";

const AUTH_WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED_IDENTITIES = 10_000;

export function createAuthRateLimiter(limit: number, windowMs = AUTH_WINDOW_MS, capacity = MAX_TRACKED_IDENTITIES) {
  let resetAt = 0;
  const counts = new Map<string, number>();

  return (key: string, now = performance.now()): number => {
    if (now >= resetAt) {
      counts.clear();
      resetAt = now + windowMs;
    }
    const count = counts.get(key);
    if ((count ?? 0) >= limit || (count === undefined && counts.size >= capacity)) {
      return Math.max(1, Math.ceil((resetAt - now) / 1000));
    }
    counts.set(key, (count ?? 0) + 1);
    return 0;
  };
}

function normalizeIp(value: string): string | null {
  const address = value.trim().split("%", 1)[0];
  const family = isIP(address);
  if (family === 4) return address;
  if (family !== 6) return null;

  const ipv6 = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(ipv6);
  if (!mapped) return ipv6;

  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function parseTrustedAuthProxies(config = ""): ReadonlySet<string> {
  return new Set(config.split(",").map(normalizeIp).filter((address) => address !== null));
}

export function authClientIp(
  remoteAddress: string | undefined,
  forwarded: string | string[] | undefined,
  trustedProxies: ReadonlySet<string>,
): string {
  let address = normalizeIp(remoteAddress ?? "") ?? "unknown";
  if (!trustedProxies.has(address) || typeof forwarded !== "string" || forwarded.length > 2048) return address;

  // Walk the proxy chain from the socket toward the client, stopping at the
  // first untrusted hop. An untrusted peer can't supply its own source address.
  const hops = forwarded.split(",");
  for (let i = hops.length - 1; i >= 0 && trustedProxies.has(address); i--) {
    const hop = normalizeIp(hops[i]);
    if (!hop) break;
    address = hop;
  }
  return address;
}

export function authIpBucket(address: string): string {
  if (!address.includes(":")) return address;
  // Limit IPv6 clients by network prefix so rotating interface addresses
  // within the same /64 doesn't keep creating fresh rate limit buckets.
  const [head, tail] = address.split("::");
  const blocks = head ? head.split(":") : [];
  if (tail !== undefined) {
    const suffix = tail ? tail.split(":") : [];
    blocks.push(...Array<string>(8 - blocks.length - suffix.length).fill("0"), ...suffix);
  }
  return blocks.slice(0, 4).join(":") + "::/64";
}

function enforceLimit(
  limit: number,
  getKey: (req: Parameters<RequestHandler>[0]) => string | null,
): RequestHandler {
  const attempt = createAuthRateLimiter(limit);
  return (req, res, next) => {
    const key = getKey(req);
    const retryAfter = key === null ? 0 : attempt(key);
    if (retryAfter) {
      res.set("Retry-After", String(retryAfter));
      res.status(429).json({ error: "Quá nhiều yêu cầu. Vui lòng thử lại sau." });
      return;
    }
    next();
  };
}

const authLimits = [
  { path: "/api/auth/login", perIp: 60, perEmail: 10 },
  { path: "/api/auth/register", perIp: 20, perEmail: 5 },
  { path: "/api/auth/password/forgot", perIp: 20, perEmail: 2 },
  { path: "/api/auth/password/reset", perIp: 40, perEmail: 10 },
];

export function registerAuthRequestLimits(app: Express) {
  const trustedProxies = parseTrustedAuthProxies(process.env.AUTH_TRUSTED_PROXIES);
  const json = express.json({ limit: "16kb", inflate: false });
  const form = express.urlencoded({ limit: "16kb", extended: false, inflate: false });

  for (const { path, perIp, perEmail } of authLimits) {
    app.post(
      path,
      enforceLimit(perIp, (req) => authIpBucket(authClientIp(req.socket.remoteAddress, req.headers["x-forwarded-for"], trustedProxies))),
      json,
      form,
      enforceLimit(perEmail, (req) => {
        const email = req.body?.email;
        if (typeof email !== "string" || email.length > 320) return null;
        return email.trim().toLowerCase() || null;
      }),
    );
  }
}
