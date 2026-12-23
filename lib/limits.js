// Limite de requêtes par IP et cache des rapports via la Cache API de Cloudflare.
// Une panne de la Cache API ne doit jamais empêcher une analyse d'aboutir.

export const REPORT_TTL_SECONDS = 600;
export const RATE_LIMIT_MAX = 10;
export const RATE_LIMIT_WINDOW_SECONDS = 600;

const CACHE_ORIGIN = "https://constat.cache";

/**
 * Calcule le SHA-256 hexadécimal d'une chaîne (ex. une IP ou une URL).
 * @param {string} value
 * @returns {Promise<string>}
 */
export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Renvoie le cache par défaut Cloudflare s'il est disponible.
 */
export function getDefaultCache() {
  try {
    return globalThis.caches?.default ?? null;
  } catch {
    return null;
  }
}

/**
 * Extrait l'adresse IP du client depuis les en-têtes HTTP.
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
 * Construit la clé de cache pour un rapport (jamais l'URL brute en chemin).
 * @param {string} normalizedUrl
 * @returns {Promise<Request>}
 */
export async function reportCacheKey(normalizedUrl) {
  const hash = await sha256Hex(normalizedUrl);
  return new Request(`${CACHE_ORIGIN}/v3/report/${hash}`);
}

/**
 * Parse une adresse IPv6 en 8 groupes de 16 bits, ou renvoie null si invalide.
 * Gère la compression `::` et les formes IPv4 mappées (ex. `::ffff:192.0.2.1`).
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
 * Normalise une IP pour la limite : en IPv6, ne garde que le préfixe /64.
 * Les IPv6 IPv4-mappées (::ffff:a.b.c.d) sont ramenées à leur IPv4.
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

  // Forme IPv4 mappée ::ffff:a.b.c.d -> a.b.c.d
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
 * Construit la clé de cache pour le compteur d'une IP sur une fenêtre de temps.
 * Contient uniquement le SHA-256 de l'IP normalisée (préfixe /64 en IPv6), jamais l'IP en clair.
 * @param {string} ip
 * @param {number} windowId
 * @returns {Promise<Request>}
 */
export async function rateLimitCacheKey(ip, windowId) {
  const ipHash = await sha256Hex(normalizeIpForRateLimit(ip));
  return new Request(`${CACHE_ORIGIN}/v1/rate/${ipHash}/${windowId}`);
}

/**
 * Vérifie et incrémente le compteur d'analyses pour une IP (10 par tranche de 10 min).
 * En cas d'erreur de la Cache API, laisse passer pour ne pas bloquer l'utilisateur.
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
 * Lit un rapport mis en cache pour cette URL, ou null si absent / cache en panne.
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
 * Enregistre un rapport dans la Cache API pour 10 minutes.
 * Ignore silencieusement toute panne de la Cache API.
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
    // Une panne du cache ne doit jamais casser la réponse.
  }
}
