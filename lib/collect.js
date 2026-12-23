// Enchaîne les étapes de collecte d'une page d'accueil et rend les faits bruts (Facts).
// Aucun jugement ici : les règles vivent dans lib/rules/.

import {
  AuditError,
  USER_AGENT,
  MAX_AUX_REDIRECTS,
  MAX_RESOURCES,
  MAX_MEASURED_IMAGES,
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
  readBodyCapped,
  decodeHtmlBytes,
  readTextCapped,
  runWithConcurrency,
} from "./net.js";
import { extractPageFacts, resolveUrl, cut300 } from "./page.js";

export { AuditError, USER_AGENT };

function extractHeadersFacts(headers, finalUrl) {
  const isHttps = finalUrl.startsWith("https:");
  const hstsRaw = headers.get("strict-transport-security") || "";
  const hsts = isHttps ? /max-age\s*=\s*[1-9]\d*/i.test(hstsRaw) : false;

  const nosniffRaw = (headers.get("x-content-type-options") || "").toLowerCase();
  const nosniff = nosniffRaw.includes("nosniff");

  const xfo = (headers.get("x-frame-options") || "").trim().toLowerCase();
  const csp = headers.get("content-security-policy") || "";
  const frameProtection =
    xfo === "deny" ||
    xfo === "sameorigin" ||
    /(?:^|;)\s*frame-ancestors\b/i.test(csp);

  const encoding = (headers.get("content-encoding") || "").trim().toLowerCase();
  let compression = /gzip|br|deflate|zstd/.test(encoding);
  // Entre deux serveurs de Cloudflare, la page circule sans compression : le visiteur, lui,
  // la reçoit compressée. On ne peut donc rien conclure.
  if (!compression && /cloudflare/i.test(headers.get("server") || "")) compression = null;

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
  }

  if (currentAgents.length > 0) {
    groups.push({ agents: currentAgents, rules: currentRules });
  }

  function groupBlocksRoot(matchingGroups) {
    let blocks = false;
    let allows = false;
    for (const g of matchingGroups) {
      for (const r of g.rules) {
        if (r.type === "disallow" && r.path === "/") blocks = true;
        if (r.type === "allow" && (r.path === "/" || r.path === "/$")) allows = true;
      }
    }
    return blocks && !allows;
  }

  const googleGroups = groups.filter((g) => g.agents.includes("googlebot"));
  const starGroups = groups.filter((g) => g.agents.includes("*"));
  const robotsBlocksAll =
    googleGroups.length > 0 ? groupBlocksRoot(googleGroups) : groupBlocksRoot(starGroups);

  return { robotsBlocksAll, sitemaps };
}

async function checkSitemapUrl(url, context) {
  let result = await fetchAuxWithRedirects(url, "HEAD", context);
  if (!result) return null;

  let status = result.response.status;
  let contentType = result.response.headers.get("content-type") || "";
  await cancelBody(result.response);
  result.clearTimer();

  if (status === 405) {
    result = await fetchAuxWithRedirects(url, "GET", context);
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
  const origin = new URL(finalUrl).origin;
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
      robotsTxt = true;
      const parsed = parseRobotsTxt(bodyText, origin);
      robotsBlocksAll = parsed.robotsBlocksAll;
      declaredSitemaps = parsed.sitemaps;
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
    sitemap = await checkSitemapUrl(declaredSitemaps[0], context);
    if (sitemap === false && declaredSitemaps[0] !== defaultSitemap) {
      sitemap = await checkSitemapUrl(defaultSitemap, context);
    }
  } else {
    sitemap = await checkSitemapUrl(defaultSitemap, context);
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

async function measureSingleResource(resource, context) {
  const item = { url: cut300(resource.url), type: resource.type, bytes: null };
  const result = await fetchAuxWithRedirects(resource.url, "GET", context, WEIGH_HEADERS);
  if (!result) return item;

  item.bytes = readTotalSize(result.response.status, result.response.headers);
  await cancelBody(result.response);
  result.clearTimer();
  return item;
}

/** Garde une place aux images : ce sont elles qui pèsent le plus souvent. */
function pickResources(resources) {
  const images = [];
  const others = [];
  for (const item of resources) {
    if (item.type === "image") images.push(item);
    else others.push(item);
  }
  const keptImages = Math.max(MAX_MEASURED_IMAGES, MAX_RESOURCES - others.length);
  return [...images.slice(0, keptImages), ...others].slice(0, MAX_RESOURCES);
}

async function measureResources(uniqueResources, context) {
  const found = uniqueResources.length;
  if (found === 0) {
    return { found: 0, measured: 0, totalBytes: 0, items: [] };
  }

  const toMeasure = pickResources(uniqueResources);
  const items = await runWithConcurrency(toMeasure, MAX_CONCURRENCY, (res) =>
    measureSingleResource(res, context),
  );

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
 * }} [options]
 */
export async function collect(input, options = {}) {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => Date.now());
  const pageTimeoutMs = options.pageTimeoutMs ?? DEFAULT_PAGE_TIMEOUT_MS;
  const resourceTimeoutMs = options.resourceTimeoutMs ?? DEFAULT_RESOURCE_TIMEOUT_MS;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;

  const budget = createBudget(now, totalTimeoutMs);
  const context = { fetchFn, budget, now, pageTimeoutMs, resourceTimeoutMs };

  const page = await fetchMainPage(input, context);
  const headersFacts = extractHeadersFacts(page.response.headers, page.finalUrl);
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
  });

  if (parsed.refused) {
    throw new AuditError("REFUSED");
  }

  // Vérifications annexes avant les 25 ressources pour garder de la marge dans les 40 sous-requêtes.
  const [httpRedirectsToHttps, robotsInfo] = await Promise.all([
    checkHttpRedirectsToHttps(page.requestedUrl, page.finalUrl, context),
    checkRobotsAndSitemap(page.finalUrl, context),
  ]);

  const resources = await measureResources(parsed.resources, context);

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
