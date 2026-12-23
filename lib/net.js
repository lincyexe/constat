// Couche réseau contrôlée : garde d'URL, budget de 40 sous-requêtes, délais,
// redirections manuelles, codes 52x/530 de Cloudflare et lecture bornée des corps.

import { checkUrl, hasExplicitProtocol } from "./guard.js";

export const USER_AGENT = "Constat/1.0 (+https://github.com/lincyexe/constat)";

export const MAX_SUBREQUESTS = 40;
export const MAX_REDIRECTS = 5;
export const MAX_AUX_REDIRECTS = 3;
export const MAX_RESOURCES = 25;
export const MAX_MEASURED_IMAGES = 15;
export const MAX_FOREIGN_HOST_WEIGH_REQUESTS = 12;
export const MAX_CONCURRENCY = 5;
export const MAX_HTML_BYTES = 1024 * 1024;
export const MAX_ROBOTS_BYTES = 128 * 1024;

export const DEFAULT_PAGE_TIMEOUT_MS = 8000;
export const DEFAULT_RESOURCE_TIMEOUT_MS = 4000;
export const DEFAULT_TOTAL_TIMEOUT_MS = 20000;

const PRESCAN_BYTES = 2048;
export const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const REFUSED_STATUSES = new Set([401, 403, 429, 503]);
// Cloudflare répond lui-même avec ces codes quand le site est injoignable.
const CLOUDFLARE_TIMEOUT_STATUSES = new Set([522, 524]);
const CLOUDFLARE_NETWORK_STATUSES = new Set([520, 521, 523, 525, 526, 530]);

const UTF8_DECODER = new TextDecoder("utf-8", { fatal: false });
const DEFAULT_HEADERS = { "User-Agent": USER_AGENT };

export class AuditError extends Error {
  /**
   * @param {string} code
   * @param {string} [message]
   */
  constructor(code, message = code) {
    super(message);
    this.name = "AuditError";
    this.code = code;
  }
}

export function cancelBody(res) {
  if (!res || !res.body || res.bodyUsed) return null;
  return res.body.cancel().catch(() => {});
}

export function isAbortError(err, signal) {
  if (signal && signal.aborted) return true;
  if (!err) return false;
  return err.name === "AbortError" || err.name === "TimeoutError";
}

export function createBudget(now, totalTimeoutMs) {
  return {
    used: 0,
    max: MAX_SUBREQUESTS,
    deadline: now() + totalTimeoutMs,
  };
}

export function cloudflareFailure(status) {
  if (CLOUDFLARE_TIMEOUT_STATUSES.has(status)) return "timeout";
  if (CLOUDFLARE_NETWORK_STATUSES.has(status)) return "network";
  return null;
}

export function isAntiBotHeaders(headers) {
  const cfMitigated = (headers.get("cf-mitigated") || "").toLowerCase();
  if (cfMitigated.includes("challenge")) return true;
  const datadome = (headers.get("x-datadome") || "").toLowerCase();
  if (datadome === "protected") return true;
  const waf = (headers.get("x-amzn-waf-action") || "").toLowerCase();
  return waf === "challenge" || waf === "captcha";
}

export function isHtmlContentType(contentType) {
  if (!contentType) return false;
  const semi = contentType.indexOf(";");
  const mime = (semi === -1 ? contentType : contentType.slice(0, semi)).trim().toLowerCase();
  return mime === "text/html" || mime === "application/xhtml+xml";
}

export function isXhtmlContentType(contentType) {
  if (!contentType) return false;
  const semi = contentType.indexOf(";");
  const mime = (semi === -1 ? contentType : contentType.slice(0, semi)).trim().toLowerCase();
  return mime === "application/xhtml+xml";
}

/**
 * Lance une requête contrôlée par le garde, le budget de 40 sous-requêtes et AbortSignal.
 */
export async function guardedFetch(url, options) {
  const {
    fetchFn,
    budget,
    now,
    timeoutMs,
    method = "GET",
    headers,
    beforeFetch,
    allowLocal = false,
  } = options;

  const checked = checkUrl(url, { allowImplicitProtocol: false, allowLocal });
  if (!checked.ok) {
    return { ok: false, reason: "blocked", code: checked.code };
  }

  const remaining = budget.deadline - now();
  if (remaining <= 0) {
    return { ok: false, reason: "timeout" };
  }
  if (budget.used >= budget.max) {
    return { ok: false, reason: "budget" };
  }
  if (beforeFetch) {
    const hostname = new URL(checked.url).hostname.toLowerCase();
    if (!beforeFetch(hostname)) {
      return { ok: false, reason: "host-limit" };
    }
  }

  budget.used += 1;
  const controller = new AbortController();
  const effectiveMs = Math.max(1, Math.min(timeoutMs, remaining));
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Timeout", "AbortError"));
  }, effectiveMs);

  const clearTimer = () => clearTimeout(timer);

  try {
    const response = await fetchFn(checked.url, {
      method,
      redirect: "manual",
      headers: headers ? { "User-Agent": USER_AGENT, ...headers } : DEFAULT_HEADERS,
      signal: controller.signal,
    });
    const failure = cloudflareFailure(response.status);
    if (failure) {
      await cancelBody(response);
      clearTimer();
      return { ok: false, reason: failure };
    }
    return { ok: true, response, url: checked.url, clearTimer, signal: controller.signal };
  } catch (err) {
    clearTimer();
    if (isAbortError(err, controller.signal)) {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "network" };
  }
}

/**
 * Lit la page principale en suivant jusqu'à MAX_REDIRECTS redirections à la main.
 */
export async function fetchMainPage(input, context) {
  const { fetchFn, budget, now, pageTimeoutMs, allowLocal = false } = context;
  const explicitProtocol = hasExplicitProtocol(input);
  const initialCheck = checkUrl(input, { allowLocal });
  if (!initialCheck.ok) {
    throw new AuditError(initialCheck.code);
  }

  const requestedUrl = initialCheck.url;
  let currentUrl = requestedUrl;
  let fallbackTried = false;
  const redirects = [];
  const visited = new Set([currentUrl]);
  let startedAt = now();

  while (true) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn,
      budget,
      now,
      timeoutMs: pageTimeoutMs,
      method: "GET",
      allowLocal,
      headers: {
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        // Demandé clairement, sinon Cloudflare efface l'en-tête content-encoding de la réponse.
        "Accept-Encoding": "gzip, br",
      },
    });

    if (!attempt.ok) {
      // Sans protocole explicite, repli https -> http (ou http -> https en mode local).
      if (
        !explicitProtocol &&
        !fallbackTried &&
        redirects.length === 0 &&
        attempt.reason === "network"
      ) {
        let altCandidate = null;
        if (currentUrl.startsWith("https://")) {
          altCandidate = `http://${currentUrl.slice("https://".length)}`;
        } else if (allowLocal && currentUrl.startsWith("http://")) {
          altCandidate = `https://${currentUrl.slice("http://".length)}`;
        }
        if (altCandidate) {
          const altCheck = checkUrl(altCandidate, { allowImplicitProtocol: false, allowLocal });
          if (altCheck.ok) {
            fallbackTried = true;
            currentUrl = altCheck.url;
            visited.add(currentUrl);
            startedAt = now();
            continue;
          }
        }
      }

      if (attempt.reason === "blocked") throw new AuditError(attempt.code);
      if (attempt.reason === "timeout") throw new AuditError("TIMEOUT");
      throw new AuditError("UNREACHABLE");
    }

    const { response, clearTimer, signal } = attempt;
    const status = response.status;

    if (REDIRECT_STATUSES.has(status) && response.headers.get("location")) {
      const location = response.headers.get("location");
      await cancelBody(response);
      clearTimer();

      if (redirects.length >= MAX_REDIRECTS) {
        throw new AuditError("TOO_MANY_REDIRECTS");
      }

      let resolvedNext;
      try {
        resolvedNext = new URL(location, currentUrl).href;
      } catch {
        throw new AuditError("HTTP_ERROR");
      }

      const nextCheck = checkUrl(resolvedNext, { allowImplicitProtocol: false, allowLocal });
      if (!nextCheck.ok) throw new AuditError(nextCheck.code);
      if (visited.has(nextCheck.url)) throw new AuditError("TOO_MANY_REDIRECTS");

      redirects.push(nextCheck.url);
      visited.add(nextCheck.url);
      currentUrl = nextCheck.url;
      continue;
    }

    const responseMs = Math.max(0, Math.round(now() - startedAt));

    if (REFUSED_STATUSES.has(status) || isAntiBotHeaders(response.headers)) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("REFUSED");
    }

    if (status < 200 || status >= 400) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("HTTP_ERROR");
    }

    if (!isHtmlContentType(response.headers.get("content-type"))) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("NOT_HTML");
    }

    return {
      response,
      clearTimer,
      signal,
      requestedUrl,
      finalUrl: currentUrl,
      status,
      redirects,
      responseMs,
    };
  }
}

/**
 * Suit jusqu'à MAX_AUX_REDIRECTS redirections pour une ressource auxiliaire.
 */
export async function fetchAuxWithRedirects(url, method, context, headers, extraOptions = {}) {
  let currentUrl = url;
  let visited = null;

  for (let hop = 0; hop <= MAX_AUX_REDIRECTS; hop++) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn: context.fetchFn,
      budget: context.budget,
      now: context.now,
      timeoutMs: context.resourceTimeoutMs,
      method,
      headers,
      beforeFetch: extraOptions.beforeFetch,
      allowLocal: context.allowLocal,
    });

    if (!attempt.ok) return null;

    const { response, clearTimer } = attempt;
    const status = response.status;
    const location = response.headers.get("location");

    if (REDIRECT_STATUSES.has(status) && location) {
      await cancelBody(response);
      clearTimer();
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).href;
      } catch {
        return null;
      }
      if (!visited) visited = new Set([currentUrl]);
      if (visited.has(nextUrl)) return null;
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    return { response, clearTimer, finalUrl: currentUrl };
  }

  return null;
}

function concatChunks(chunks, total) {
  if (chunks.length === 0) return new Uint8Array(0);
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Lit au plus `maxBytes` octets d'une réponse et coupe immédiatement le flux au-delà.
 */
export async function readBodyCapped(response, maxBytes) {
  if (!response.body) {
    return { bytes: new Uint8Array(0), truncated: false };
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;

    if (total >= maxBytes) {
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }

    if (total + value.byteLength > maxBytes) {
      const keep = maxBytes - total;
      if (keep > 0) {
        chunks.push(value.subarray(0, keep));
        total = maxBytes;
      }
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }

    chunks.push(value);
    total += value.byteLength;
  }

  return { bytes: concatChunks(chunks, total), truncated };
}

function extractCharsetFromContentType(contentType) {
  if (!contentType) return null;
  const match = /charset\s*=\s*["']?([^\s;"']+)/i.exec(contentType);
  return match ? match[1].trim().toLowerCase() : null;
}

function normalizeCharset(label) {
  if (!label) return null;
  const lower = label.trim().toLowerCase();
  const mapped =
    lower === "iso-8859-1" || lower === "latin1" || lower === "latin-1" || lower === "iso8859-1"
      ? "windows-1252"
      : lower;
  if (mapped === "utf-8" || mapped === "utf8") return "utf-8";
  try {
    new TextDecoder(mapped);
    return mapped;
  } catch {
    return null;
  }
}

function sniffCharsetFromBytes(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return "utf-8";
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";

  let ascii = "";
  const limit = Math.min(bytes.length, PRESCAN_BYTES);
  for (let i = 0; i < limit; i++) {
    ascii += String.fromCharCode(bytes[i]);
  }

  const direct = /<meta\b[^>]*\bcharset\s*=\s*["']?\s*([a-zA-Z0-9._-]+)/i.exec(ascii);
  if (direct) {
    const valid = normalizeCharset(direct[1]);
    if (valid) return valid;
  }

  const httpEquiv =
    /<meta\b[^>]*http-equiv\s*=\s*["']?content-type["']?[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)/i.exec(
      ascii,
    ) ||
    /<meta\b[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)[^"']*["'][^>]*http-equiv\s*=\s*["']?content-type["']?/i.exec(
      ascii,
    );
  if (httpEquiv) {
    const valid = normalizeCharset(httpEquiv[1]);
    if (valid) return valid;
  }

  return null;
}

/**
 * Détecte l'encodage (en-tête HTTP, BOM ou <meta charset>) et décode les octets une seule fois.
 */
export function decodeHtmlBytes(bytes, contentType) {
  const headerCharset = normalizeCharset(extractCharsetFromContentType(contentType));
  const charset = headerCharset || sniffCharsetFromBytes(bytes) || "utf-8";
  if (charset === "utf-8") {
    return UTF8_DECODER.decode(bytes);
  }
  return new TextDecoder(charset, { fatal: false }).decode(bytes);
}

export async function readTextCapped(response, maxBytes) {
  try {
    const { bytes } = await readBodyCapped(response, maxBytes);
    return UTF8_DECODER.decode(bytes);
  } catch {
    await cancelBody(response);
    return null;
  }
}

/**
 * Exécute une fonction sur une liste avec au plus `limit` appels simultanés.
 */
export async function runWithConcurrency(items, limit, workerFn) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const idx = nextIndex;
      nextIndex += 1;
      results[idx] = await workerFn(items[idx], idx);
    }
  }

  const count = Math.min(limit, items.length);
  const workers = new Array(count);
  for (let i = 0; i < count; i++) {
    workers[i] = worker();
  }
  await Promise.all(workers);
  return results;
}
