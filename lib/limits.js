// Per-IP request limit and report cache, using Cloudflare's Cache API.
// A Cache API outage must never prevent an analysis from completing.

export const REPORT_TTL_SECONDS = 600;
export const RATE_LIMIT_MAX = 10;
export const RATE_LIMIT_WINDOW_SECONDS = 600;

const CACHE_ORIGIN = "https://constat.cache";

/**
 * Computes the hexadecimal SHA-256 of a string (an IP address or a URL).
 * @param {string} value
 * @returns {Promise<string>}
 */
export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Returns Cloudflare's default cache if it is available.
 */
export function getDefaultCache() {
  try {
    return globalThis.caches?.default ?? null;
  } catch {
    return null;
  }
}

/**
 * Reads the client's IP address from the HTTP headers.
 * @param {Request} request
 * @returns {string}
 */
export function extractClientIp(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim();

  const xff = request.headers.get("x-forwarded-for");
  if (xff && xff.trim()) {
    const first = xff.split(",")[0].trim();
    if (first) return first;
  }

  return "unknown";
}

/**
 * Builds the cache key of a report (the raw URL never appears in the path).
 * @param {string} normalizedUrl
 * @returns {Promise<Request>}
 */
export async function reportCacheKey(normalizedUrl) {
  const hash = await sha256Hex(normalizedUrl);
  return new Request(`${CACHE_ORIGIN}/v3/report/${hash}`);
}

/**
 * Parses an IPv6 address into 8 groups of 16 bits, or returns null if it is invalid.
 * Handles `::` compression and mapped IPv4 forms (such as `::ffff:192.0.2.1`).
 * @param {string} raw
 * @returns {number[] | null}
 */
function parseIpv6Groups(raw) {
  let text = raw;
  const lastColon = text.lastIndexOf(":");
  const lastPart = lastColon === -1 ? "" : text.slice(lastColon + 1);
  if (lastPart.includes(".")) {
    const octets = lastPart.split(".");
    if (octets.length !== 4) return null;
    const nums = octets.map((o) => (/^\d{1,3}$/.test(o) ? Number(o) : -1));
    if (nums.some((n) => n < 0 || n > 255)) return null;
    const hi = ((nums[0] << 8) | nums[1]).toString(16);
    const lo = ((nums[2] << 8) | nums[3]).toString(16);
    text = `${text.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = text.split("::");
  if (halves.length > 2) return null;

  const parseSide = (side) => {
    if (!side) return [];
    const parts = side.split(":");
    const out = [];
    for (const p of parts) {
      if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
      out.push(parseInt(p, 16));
    }
    return out;
  };

  const left = parseSide(halves[0]);
  if (!left) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;

  const right = parseSide(halves[1]);
  if (!right) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;

  return [...left, ...new Array(missing).fill(0), ...right];
}

/**
 * Normalizes an IP address for the limit: for IPv6, only the /64 prefix is kept.
 * IPv4-mapped IPv6 addresses (::ffff:a.b.c.d) are brought back to their IPv4.
 * @param {string} ip
 * @returns {string}
 */
export function normalizeIpForRateLimit(ip) {
  let clean = String(ip ?? "").trim();
  if (!clean) return "unknown";
  if (clean.startsWith("[") && clean.endsWith("]")) clean = clean.slice(1, -1);
  const zoneIdx = clean.indexOf("%");
  if (zoneIdx !== -1) clean = clean.slice(0, zoneIdx);

  if (!clean.includes(":")) return clean.toLowerCase();

  const groups = parseIpv6Groups(clean);
  if (!groups) return clean.toLowerCase();

  // Mapped IPv4 form ::ffff:a.b.c.d -> a.b.c.d
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    return `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
  }

  const prefix = groups
    .slice(0, 4)
    .map((g) => g.toString(16).padStart(4, "0"))
    .join(":");
  return `${prefix}::/64`;
}

/**
 * Builds the cache key of an IP address's counter for a time window.
 * Only contains the SHA-256 of the normalized IP (/64 prefix for IPv6), never the IP itself.
 * @param {string} ip
 * @param {number} windowId
 * @returns {Promise<Request>}
 */
export async function rateLimitCacheKey(ip, windowId) {
  const ipHash = await sha256Hex(normalizeIpForRateLimit(ip));
  return new Request(`${CACHE_ORIGIN}/v1/rate/${ipHash}/${windowId}`);
}

/**
 * Checks and increments the analysis counter of an IP address (10 per 10-minute window).
 * If the Cache API fails, lets the request through rather than blocking the user.
 * @param {string} ip
 * @param {{ cache?: Cache | null, now?: () => number, max?: number, windowSeconds?: number }} [options]
 * @returns {Promise<{ allowed: boolean, remaining: number, retryAfter: number }>}
 */
export async function checkRateLimit(ip, options = {}) {
  const max = options.max ?? RATE_LIMIT_MAX;
  const windowSeconds = options.windowSeconds ?? RATE_LIMIT_WINDOW_SECONDS;
  const now = options.now ?? (() => Date.now());
  const cache = options.cache === undefined ? getDefaultCache() : options.cache;

  if (!cache) {
    return { allowed: true, remaining: max, retryAfter: 0 };
  }

  try {
    const nowMs = now();
    const windowMs = windowSeconds * 1000;
    const windowId = Math.floor(nowMs / windowMs);
    const windowEndMs = (windowId + 1) * windowMs;
    const retryAfter = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));

    const key = await rateLimitCacheKey(ip, windowId);
    const existing = await cache.match(key);

    let count = 0;
    if (existing) {
      const data = await existing.json();
      if (data && typeof data.count === "number" && Number.isFinite(data.count)) {
        count = data.count;
      }
    }

    if (count >= max) {
      return { allowed: false, remaining: 0, retryAfter };
    }

    const nextCount = count + 1;
    await cache.put(
      key,
      new Response(JSON.stringify({ count: nextCount }), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `public, max-age=${retryAfter}`,
        },
      }),
    );

    return { allowed: true, remaining: Math.max(0, max - nextCount), retryAfter: 0 };
  } catch {
    return { allowed: true, remaining: max, retryAfter: 0 };
  }
}

/**
 * Reads the cached report for this URL, or returns null if it is missing or the cache is down.
 * @param {string} normalizedUrl
 * @param {{ cache?: Cache | null }} [options]
 */
export async function getCachedReport(normalizedUrl, options = {}) {
  const cache = options.cache === undefined ? getDefaultCache() : options.cache;
  if (!cache) return null;

  try {
    const key = await reportCacheKey(normalizedUrl);
    const hit = await cache.match(key);
    if (!hit) return null;
    return await hit.json();
  } catch {
    return null;
  }
}

/**
 * Stores a report in the Cache API for 10 minutes.
 * Silently ignores any Cache API failure.
 * @param {string} normalizedUrl
 * @param {unknown} report
 * @param {{ cache?: Cache | null, ttlSeconds?: number }} [options]
 */
export async function putCachedReport(normalizedUrl, report, options = {}) {
  const cache = options.cache === undefined ? getDefaultCache() : options.cache;
  const ttlSeconds = options.ttlSeconds ?? REPORT_TTL_SECONDS;
  if (!cache) return;

  try {
    const key = await reportCacheKey(normalizedUrl);
    await cache.put(
      key,
      new Response(JSON.stringify(report), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `public, max-age=${ttlSeconds}`,
        },
      }),
    );
  } catch {
    // A cache failure must never break the response.
  }
}
