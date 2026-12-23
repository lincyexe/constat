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
  return new Request(`${CACHE_ORIGIN}/v2/report/${hash}`);
}

/**
 * Construit la clé de cache pour le compteur d'une IP sur une fenêtre de temps.
 * Contient uniquement le SHA-256 de l'IP, jamais l'IP en clair.
 * @param {string} ip
 * @param {number} windowId
 * @returns {Promise<Request>}
 */
export async function rateLimitCacheKey(ip, windowId) {
  const ipHash = await sha256Hex(ip);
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
