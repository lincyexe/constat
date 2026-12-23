// Enchaîne les étapes de collecte d'une page d'accueil et rend les faits bruts (Facts).
// Aucun jugement ici : les règles vivent dans lib/rules/.

import {
  AuditError,
  USER_AGENT,
  MAX_AUX_REDIRECTS,
  MAX_RESOURCES,
  MAX_MEASURED_IMAGES,
  MAX_FOREIGN_HOST_WEIGH_REQUESTS,
  MAX_CONCURRENCY,
  MAX_HTML_BYTES,
  MAX_ROBOTS_BYTES,
  DEFAULT_PAGE_TIMEOUT_MS,
  DEFAULT_RESOURCE_TIMEOUT_MS,
  DEFAULT_TOTAL_TIMEOUT_MS,
  REDIRECT_STATUSES,
  createBudget,
  guardedFetch,
  fetchMainPage,
  fetchAuxWithRedirects,
  cancelBody,
  isAbortError,
  isHtmlContentType,
  isXhtmlContentType,
  readBodyCapped,
  decodeHtmlBytes,
  readTextCapped,
} from "./net.js";
import { extractPageFacts, resolveUrl, cut300 } from "./page.js";

export { AuditError, USER_AGENT };

// Suffixes publics ou d'hébergement partagé qui ne doivent jamais être pris pour le domaine parent d'un site.
const SHARED_PARENT_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "co.jp", "co.nz",
  "com.fr", "asso.fr", "gouv.fr", "tm.fr", "com.es", "com.br", "com.mx",
  "pages.dev", "workers.dev", "wixsite.com", "myshopify.com", "wordpress.com",
  "blogspot.com", "github.io", "gitlab.io", "netlify.app", "vercel.app",
  "herokuapp.com", "azurewebsites.net", "jimdofree.com", "webnode.fr",
]);

function isSameOrSubdomain(candidate, base) {
  return candidate === base || candidate.endsWith(`.${base}`);
}

function isValidParentDomain(candidate, siteHost) {
  return (
    candidate.includes(".") &&
    !SHARED_PARENT_SUFFIXES.has(candidate) &&
    siteHost.endsWith(`.${candidate}`)
  );
}

/** Autorise un sitemap sur le même hôte, un sous-domaine ou le domaine parent du site analysé. */
function isAllowedSitemapHost(candidateHost, siteHost) {
  return isSameOrSubdomain(candidateHost, siteHost) || isValidParentDomain(candidateHost, siteHost);
}

/** Indique si un hôte appartient au site analysé (même hôte ou sous-domaine du site). */
function isSiteOwnedHost(candidateHost, siteHost) {
  if (isSameOrSubdomain(candidateHost, siteHost)) return true;
  // www.boutique.fr -> boutique.fr et ses sous-domaines (ex. cdn.boutique.fr) appartiennent au même site.
  if (siteHost.startsWith("www.")) {
    const bare = siteHost.slice(4);
    if (bare.includes(".") && !SHARED_PARENT_SUFFIXES.has(bare)) {
      return isSameOrSubdomain(candidateHost, bare);
    }
  }
  return false;
}

function hasValidXfo(raw) {
  if (!raw) return false;
  const parts = raw.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => p === "deny" || p === "sameorigin");
}

function hasRestrictiveFrameAncestors(csp) {
  if (!csp) return false;
  for (const policy of csp.split(",")) {
    for (const directive of policy.split(";")) {
      const trimmed = directive.trim();
      if (!/^frame-ancestors(?:\s|$)/i.test(trimmed)) continue;
      const tokens = trimmed.slice("frame-ancestors".length).trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;
      const wildcard = tokens.some(
        (t) => t === "*" || t === "http:" || t === "https:" || t === "http://*" || t === "https://*",
      );
      if (!wildcard) return true;
    }
  }
  return false;
}

function extractHeadersFacts(headers, finalUrl, viaCloudflare = false) {
  const isHttps = finalUrl.startsWith("https:");
  const hstsRaw = headers.get("strict-transport-security") || "";
  const hsts = isHttps ? /max-age\s*=\s*"?[1-9]\d*"?/i.test(hstsRaw) : false;

  const nosniffRaw = (headers.get("x-content-type-options") || "").toLowerCase();
  const nosniff = nosniffRaw.includes("nosniff");

  const frameProtection =
    hasValidXfo(headers.get("x-frame-options") || "") ||
    hasRestrictiveFrameAncestors(headers.get("content-security-policy") || "");

  const encoding = (headers.get("content-encoding") || "").trim().toLowerCase();
  let compression = /gzip|br|deflate|zstd/.test(encoding);
  // Entre deux serveurs de Cloudflare, la page circule sans compression : le visiteur, lui,
  // la reçoit compressée. Hors Cloudflare, l'absence de compression est un vrai fait.
  if (viaCloudflare && !compression && /cloudflare/i.test(headers.get("server") || "")) {
    compression = null;
  }

  return { hsts, nosniff, frameProtection, compression };
}

/**
 * Teste si http://<hôte>/ redirige vers https://.
 */
async function checkHttpRedirectsToHttps(requestedUrl, finalUrl, context) {
  if (!finalUrl.startsWith("https://")) {
    return false;
  }

  const finalParsed = new URL(finalUrl);
  const reqParsed = new URL(requestedUrl);
  if (reqParsed.protocol === "http:" && reqParsed.host === finalParsed.host) {
    return true;
  }

  let currentUrl = `http://${finalParsed.host}/`;
  const visited = new Set([currentUrl]);

  for (let hop = 0; hop <= MAX_AUX_REDIRECTS; hop++) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn: context.fetchFn,
      budget: context.budget,
      now: context.now,
      timeoutMs: context.resourceTimeoutMs,
      method: "GET",
      allowLocal: context.allowLocal,
    });

    if (!attempt.ok) return null;

    const { response, clearTimer } = attempt;
    const status = response.status;
    const location = response.headers.get("location");
    await cancelBody(response);
    clearTimer();

    if (REDIRECT_STATUSES.has(status) && location) {
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).href;
      } catch {
        return false;
      }
      if (nextUrl.startsWith("https://")) return true;
      if (visited.has(nextUrl)) return false;
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    if (status >= 200 && status < 400) return false;
    return null;
  }

  return false;
}

function rootRuleSpecificity(path) {
  if (path === "/") return 1;
  if (path === "/$" || /^\/\*+$/.test(path)) return 2;
  return 0;
}

function parseRobotsTxt(text, origin) {
  const groups = [];
  let currentAgents = [];
  let currentRules = [];
  let sawRuleInGroup = false;
  const sitemaps = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const hash = rawLine.indexOf("#");
    const line = (hash === -1 ? rawLine : rawLine.slice(0, hash)).trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;

    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === "sitemap" && val) {
      const resolved = resolveUrl(val, origin);
      if (resolved) sitemaps.push(resolved);
      continue;
    }

    if (key === "user-agent") {
      if (sawRuleInGroup) {
        groups.push({ agents: currentAgents, rules: currentRules });
        currentAgents = [];
        currentRules = [];
        sawRuleInGroup = false;
      }
      currentAgents.push(val.toLowerCase());
    } else if (key === "disallow" || key === "allow") {
      sawRuleInGroup = true;
      currentRules.push({ type: key, path: val });
    }
    // Google ignore toute autre ligne (Crawl-delay, ligne vide) : elle ne sépare pas deux robots.
    // https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt
  }

  if (currentAgents.length > 0) {
    groups.push({ agents: currentAgents, rules: currentRules });
  }

  function groupBlocksRoot(matchingGroups) {
    let maxDisallow = 0;
    let maxAllow = 0;
    for (const g of matchingGroups) {
      for (const r of g.rules) {
        const spec = rootRuleSpecificity(r.path);
        if (spec === 0) continue;
        if (r.type === "disallow" && spec > maxDisallow) maxDisallow = spec;
        if (r.type === "allow" && spec > maxAllow) maxAllow = spec;
      }
    }
    // En cas d'égalité de spécificité, Allow l'emporte (RFC 9309).
    return maxDisallow > 0 && maxDisallow > maxAllow;
  }

  const googleGroups = groups.filter((g) => g.agents.includes("googlebot"));
  const starGroups = groups.filter((g) => g.agents.includes("*"));
  const robotsBlocksAll =
    googleGroups.length > 0 ? groupBlocksRoot(googleGroups) : groupBlocksRoot(starGroups);

  return { robotsBlocksAll, sitemaps };
}

async function checkSitemapUrl(url, context, siteHost) {
  const hostGuard = { beforeFetch: (host) => isAllowedSitemapHost(host, siteHost) };
  let result = await fetchAuxWithRedirects(url, "HEAD", context, undefined, hostGuard);
  if (!result) return null;

  let status = result.response.status;
  let contentType = result.response.headers.get("content-type") || "";
  await cancelBody(result.response);
  result.clearTimer();

  if (status === 405) {
    result = await fetchAuxWithRedirects(url, "GET", context, undefined, hostGuard);
    if (!result) return null;
    status = result.response.status;
    contentType = result.response.headers.get("content-type") || "";
    await cancelBody(result.response);
    result.clearTimer();
  }

  if (status >= 200 && status < 300) return !isHtmlContentType(contentType);
  if (status === 404 || status === 410) return false;
  return null;
}

async function checkRobotsAndSitemap(finalUrl, context) {
  const finalParsed = new URL(finalUrl);
  const origin = finalParsed.origin;
  const siteHost = finalParsed.hostname.toLowerCase();
  const robotsUrl = `${origin}/robots.txt`;

  let robotsTxt = null;
  let robotsBlocksAll = null;
  let declaredSitemaps = [];

  const robotsRes = await fetchAuxWithRedirects(robotsUrl, "GET", context);
  if (robotsRes) {
    const { response, clearTimer } = robotsRes;
    const status = response.status;
    const ct = response.headers.get("content-type") || "";

    if (status >= 200 && status < 300 && !isHtmlContentType(ct)) {
      const bodyText = await readTextCapped(response, MAX_ROBOTS_BYTES);
      clearTimer();
      if (bodyText !== null) {
        robotsTxt = true;
        const parsed = parseRobotsTxt(bodyText, origin);
        robotsBlocksAll = parsed.robotsBlocksAll;
        declaredSitemaps = parsed.sitemaps.filter((sm) => {
          try {
            return isAllowedSitemapHost(new URL(sm).hostname.toLowerCase(), siteHost);
          } catch {
            return false;
          }
        });
      }
    } else if (
      status === 404 ||
      status === 410 ||
      (status >= 200 && status < 300 && isHtmlContentType(ct))
    ) {
      await cancelBody(response);
      clearTimer();
      robotsTxt = false;
      robotsBlocksAll = false;
    } else {
      await cancelBody(response);
      clearTimer();
    }
  }

  const defaultSitemap = `${origin}/sitemap.xml`;
  let sitemap = null;

  if (declaredSitemaps.length > 0) {
    sitemap = await checkSitemapUrl(declaredSitemaps[0], context, siteHost);
    if (sitemap === false && declaredSitemaps[0] !== defaultSitemap) {
      sitemap = await checkSitemapUrl(defaultSitemap, context, siteHost);
    }
  } else {
    sitemap = await checkSitemapUrl(defaultSitemap, context, siteHost);
  }

  return { robotsTxt, robotsBlocksAll, sitemap };
}

// Demande un seul octet : la réponse annonce la taille totale sans tout télécharger.
// HEAD serait plus simple, mais plusieurs hébergeurs n'y donnent pas la taille.
// "identity" évite la compression à la volée, qui cache la taille. Un serveur qui compresse
// quand même annonce la taille compressée : c'est celle qui voyage, donc on la garde.
const WEIGH_HEADERS = { Range: "bytes=0-0", "Accept-Encoding": "identity" };

/** Lit la taille totale annoncée par le serveur, ou null si elle est inconnue. */
export function readTotalSize(status, headers) {
  if (status === 206) {
    const match = /^bytes \d+-\d+\/(\d+)$/.exec((headers.get("content-range") || "").trim());
    return match ? Number(match[1]) : null;
  }
  const length = (headers.get("content-length") || "").trim();
  return status === 200 && /^\d+$/.test(length) ? Number(length) : null;
}

async function measureSingleResource(resource, context, beforeFetch) {
  const item = { url: cut300(resource.url), type: resource.type, bytes: null };
  let sentAny = false;
  const guardedBeforeFetch = (host) => {
    if (!beforeFetch(host)) return false;
    sentAny = true;
    return true;
  };
  const result = await fetchAuxWithRedirects(resource.url, "GET", context, WEIGH_HEADERS, {
    beforeFetch: guardedBeforeFetch,
  });
  if (!result) return { item, skipped: !sentAny };

  item.bytes = readTotalSize(result.response.status, result.response.headers);
  await cancelBody(result.response);
  result.clearTimer();
  return { item, skipped: false };
}

/** Garde une place prioritaire aux images tout en conservant le reste en réserve si un hôte sature. */
function orderResources(resources) {
  const images = [];
  const others = [];
  for (const item of resources) {
    if (item.type === "image") images.push(item);
    else others.push(item);
  }
  const keptImages = Math.max(MAX_MEASURED_IMAGES, MAX_RESOURCES - others.length);
  return [...images.slice(0, keptImages), ...others, ...images.slice(keptImages)];
}

async function measureResources(uniqueResources, finalUrl, context) {
  const found = uniqueResources.length;
  if (found === 0) {
    return { found: 0, measured: 0, totalBytes: 0, items: [] };
  }

  const siteHost = new URL(finalUrl).hostname.toLowerCase();
  const ordered = orderResources(uniqueResources);
  const foreignHostHits = new Map();

  function canHitHost(host) {
    return (
      isSiteOwnedHost(host, siteHost) ||
      (foreignHostHits.get(host) || 0) < MAX_FOREIGN_HOST_WEIGH_REQUESTS
    );
  }

  function claimHostHit(host) {
    if (isSiteOwnedHost(host, siteHost)) return true;
    const used = foreignHostHits.get(host) || 0;
    if (used >= MAX_FOREIGN_HOST_WEIGH_REQUESTS) return false;
    foreignHostHits.set(host, used + 1);
    return true;
  }

  const items = [];
  let nextIndex = 0;
  let reserved = 0;

  async function worker() {
    while (nextIndex < ordered.length && reserved < MAX_RESOURCES) {
      const res = ordered[nextIndex];
      nextIndex += 1;

      let initialHost = "";
      try {
        initialHost = new URL(res.url).hostname.toLowerCase();
      } catch {
        continue;
      }
      if (!canHitHost(initialHost)) continue;

      reserved += 1;
      const { item, skipped } = await measureSingleResource(res, context, claimHostHit);
      if (skipped) {
        reserved -= 1;
        continue;
      }
      items.push(item);
    }
  }

  const count = Math.min(MAX_CONCURRENCY, ordered.length);
  await Promise.all(Array.from({ length: count }, () => worker()));

  let measured = 0;
  let totalBytes = 0;
  for (const item of items) {
    if (item.bytes !== null) {
      measured += 1;
      totalBytes += item.bytes;
    }
  }

  return { found, measured, totalBytes, items };
}

/**
 * Collecte tous les faits de la page d'accueil d'un site.
 * @param {string} input
 * @param {{
 *   fetch?: typeof fetch,
 *   now?: () => number,
 *   pageTimeoutMs?: number,
 *   resourceTimeoutMs?: number,
 *   totalTimeoutMs?: number,
 *   allowLocal?: boolean,
 *   viaCloudflare?: boolean,
 * }} [options]
 */
export async function collect(input, options = {}) {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => Date.now());
  const pageTimeoutMs = options.pageTimeoutMs ?? DEFAULT_PAGE_TIMEOUT_MS;
  const resourceTimeoutMs = options.resourceTimeoutMs ?? DEFAULT_RESOURCE_TIMEOUT_MS;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  const allowLocal = Boolean(options.allowLocal);
  const viaCloudflare = Boolean(options.viaCloudflare);

  const budget = createBudget(now, totalTimeoutMs);
  const context = { fetchFn, budget, now, pageTimeoutMs, resourceTimeoutMs, allowLocal };

  const page = await fetchMainPage(input, context);
  const headersFacts = extractHeadersFacts(page.response.headers, page.finalUrl, viaCloudflare);
  const xRobotsTag = page.response.headers.get("x-robots-tag");
  const contentType = page.response.headers.get("content-type");

  let htmlString;
  let bodyMeta;
  try {
    bodyMeta = await readBodyCapped(page.response, MAX_HTML_BYTES);
    htmlString = decodeHtmlBytes(bodyMeta.bytes, contentType);
  } catch (err) {
    if (isAbortError(err, page.signal)) {
      throw new AuditError("TIMEOUT");
    }
    throw new AuditError("UNREACHABLE");
  } finally {
    page.clearTimer();
  }

  const parsed = extractPageFacts(htmlString, {
    finalUrl: page.finalUrl,
    xRobotsTag,
    bytes: bodyMeta.bytes.byteLength,
    truncated: bodyMeta.truncated,
    isXhtml: isXhtmlContentType(contentType),
  });

  if (parsed.refused) {
    throw new AuditError("REFUSED");
  }

  // Vérifications annexes avant les 25 ressources pour garder de la marge dans les 40 sous-requêtes.
  const [httpRedirectsToHttps, robotsInfo] = await Promise.all([
    checkHttpRedirectsToHttps(page.requestedUrl, page.finalUrl, context),
    checkRobotsAndSitemap(page.finalUrl, context),
  ]);

  const resources = await measureResources(parsed.resources, page.finalUrl, context);

  return {
    requestedUrl: page.requestedUrl,
    finalUrl: page.finalUrl,
    fetchedAt: new Date(now()).toISOString(),
    status: page.status,
    redirects: page.redirects,
    responseMs: page.responseMs,
    httpRedirectsToHttps,
    headers: headersFacts,
    html: parsed.html,
    resources,
    robotsTxt: robotsInfo.robotsTxt,
    robotsBlocksAll: robotsInfo.robotsBlocksAll,
    sitemap: robotsInfo.sitemap,
  };
}
